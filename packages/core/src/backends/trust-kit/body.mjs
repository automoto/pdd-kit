import { execFile, execFileSync, spawn, spawnSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { accessSync, closeSync, constants, existsSync, fstatSync, lstatSync, openSync, readFileSync, readSync, realpathSync, statSync } from "node:fs";
import { access, link, lstat, mkdir, mkdtemp, readFile, readdir, realpath, rm, stat, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { homedir, tmpdir } from "node:os";
import { basename, dirname, extname, isAbsolute, join, posix, relative, resolve, sep, win32 } from "node:path";
import { fileURLToPath } from "node:url";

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

// shell-words.ts
const module_shell_words = (() => {
/**
 * How `pdd-kit tool env` writes a path or a value so a shell reads it back unchanged, proved with LemmaScript.
 *
 * Each runtime function is a loop over the text's characters. The readers below are the specification: what a POSIX
 * shell and what PowerShell make of the words these functions write. The readers run only in this file's proofs and
 * tests.
 */
/**
 * What a POSIX shell reads from `word`, starting at index `i`, as quote removal does: `'…'` keeps every character
 * inside it, `\c` outside quotes is the character `c` (but a backslash before a newline joins lines instead), `:` is
 * itself, and `"$PATH"` is the value `path` of PATH. `state` is 0 outside quotes, 1 inside single quotes and 2 after a
 * backslash; `acc` is what was read before `i`. It fails (`ok` false) for anything else: an unquoted space, `$`, `~`
 * or any other character a shell might expand or split, and a word that ends inside quotes or after a backslash.
 */
//@ pure
function readShFrom(word, i, state, acc, path) {
    //@ type i nat
    //@ decreases word.length - i
    if (i >= word.length)
        return state === 0 ? { ok: true, text: acc } : { ok: false, text: "" };
    const c = word.slice(i, i + 1);
    if (state === 1) {
        if (c === "'")
            return readShFrom(word, i + 1, 0, acc, path);
        return readShFrom(word, i + 1, 1, acc + c, path);
    }
    if (state === 2) {
        if (c === "\n")
            return { ok: false, text: "" };
        return readShFrom(word, i + 1, 0, acc + c, path);
    }
    if (c === "'")
        return readShFrom(word, i + 1, 1, acc, path);
    if (c === "\\")
        return readShFrom(word, i + 1, 2, acc, path);
    if (c === ":")
        return readShFrom(word, i + 1, 0, acc + ":", path);
    if (word.slice(i, i + 7) === "\"$PATH\"")
        return readShFrom(word, i + 7, 0, acc + path, path);
    return { ok: false, text: "" };
}
/** What a POSIX shell reads from the whole of `word`, with `path` the value of PATH. */
//@ pure
function readShWord(word, path) {
    // Note: a call is the reader itself, which the spot functions below rely on.
    //@ ensures \result === readShWord(word, path)
    return readShFrom(word, 0, 0, "", path);
}
/** The value an sh line `export PATH=…` gives PATH, when the shell's PATH was `path`. */
//@ pure
function readShPathLine(line, path) {
    // Note: a call is the reader itself, which the spot functions below rely on.
    //@ ensures \result === readShPathLine(line, path)
    if (line.slice(0, 12) !== "export PATH=")
        return { ok: false, text: "" };
    return readShFrom(line, 12, 0, "", path);
}
/** PowerShell reads ‘ ’ ‚ ‛ as single quotes too. */
//@ pure
function isPowershellQuote(c) {
    // Note: the call is the function itself, which the quoting loop's proof relies on.
    //@ ensures \result === isPowershellQuote(c)
    return c === "'" || c === "‘" || c === "’" || c === "‚" || c === "‛";
}
/**
 * What PowerShell makes of the expression `expr` from index `i`: single-quoted strings, where two quotes in a row are
 * the second of them, `[IO.Path]::PathSeparator` (the value `separator`) and `$env:PATH` (the value `path`), joined by
 * ` + `. `state` is 0 where a term starts, 1 inside a string and 2 after a term; `acc` is the value so far. It fails
 * (`ok` false) for anything else, and for an expression that doesn't end after a term.
 */
//@ pure
function readPowershellFrom(expr, i, state, acc, separator, path) {
    //@ type i nat
    //@ decreases expr.length - i
    if (i >= expr.length)
        return state === 2 ? { ok: true, text: acc } : { ok: false, text: "" };
    const c = expr.slice(i, i + 1);
    if (state === 1) {
        if (isPowershellQuote(c)) {
            const next = expr.slice(i + 1, i + 2);
            if (isPowershellQuote(next))
                return readPowershellFrom(expr, i + 2, 1, acc + next, separator, path);
            return readPowershellFrom(expr, i + 1, 2, acc, separator, path);
        }
        return readPowershellFrom(expr, i + 1, 1, acc + c, separator, path);
    }
    if (state === 2) {
        if (expr.slice(i, i + 3) === " + ")
            return readPowershellFrom(expr, i + 3, 0, acc, separator, path);
        return { ok: false, text: "" };
    }
    if (isPowershellQuote(c))
        return readPowershellFrom(expr, i + 1, 1, acc, separator, path);
    if (expr.slice(i, i + 24) === "[IO.Path]::PathSeparator")
        return readPowershellFrom(expr, i + 24, 2, acc + separator, separator, path);
    if (expr.slice(i, i + 9) === "$env:PATH")
        return readPowershellFrom(expr, i + 9, 2, acc + path, separator, path);
    return { ok: false, text: "" };
}
/** What PowerShell makes of the whole of `expr`. */
//@ pure
function readPowershellExpression(expr, separator, path) {
    // Note: a call is the reader itself, which the spot functions below rely on.
    //@ ensures \result === readPowershellExpression(expr, separator, path)
    return readPowershellFrom(expr, 0, 0, "", separator, path);
}
/** The value a PowerShell line `$env:PATH = …` gives PATH, when the path separator is `separator` and PATH was `path`. */
//@ pure
function readPowershellPathLine(line, separator, path) {
    // Note: a call is the reader itself, which the spot functions below rely on.
    //@ ensures \result === readPowershellPathLine(line, separator, path)
    if (line.slice(0, 12) !== "$env:PATH = ")
        return { ok: false, text: "" };
    return readPowershellFrom(line, 12, 0, "", separator, path);
}
/** The inside of `text`'s first `n` characters as sh quoting writes them: each `'` as `'\''`. */
//@ pure
function shQuotedPrefix(text, n) {
    //@ type n nat
    //@ decreases n
    if (n === 0)
        return "";
    const c = text.slice(n - 1, n);
    return shQuotedPrefix(text, n - 1) + (c === "'" ? "'\\''" : c);
}
/** The inside of `text`'s first `n` characters as PowerShell quoting writes them: each quote twice. */
//@ pure
function powershellQuotedPrefix(text, n) {
    //@ type n nat
    //@ decreases n
    if (n === 0)
        return "";
    const c = text.slice(n - 1, n);
    return powershellQuotedPrefix(text, n - 1) + (isPowershellQuote(c) ? c + c : c);
}
/** The first `k` folders of an sh PATH line, after `export PATH=`, as `shPathLine` writes them. */
//@ pure
function shPathPrefix(folders, k) {
    //@ type k nat
    //@ decreases k
    if (k === 0)
        return "export PATH=";
    const folder = k <= folders.length ? folders[k - 1] : "";
    return shPathPrefix(folders, k - 1) + (k > 1 ? ":" : "") + "'" + shQuotedPrefix(folder, folder.length) + "'";
}
/** The first `k` folders of a PowerShell PATH line, after `$env:PATH = `, as `powershellPathLine` writes them. */
//@ pure
function powershellPathPrefix(folders, k) {
    //@ type k nat
    //@ decreases k
    if (k === 0)
        return "$env:PATH = ";
    const folder = k <= folders.length ? folders[k - 1] : "";
    return powershellPathPrefix(folders, k - 1) + "'" + powershellQuotedPrefix(folder, folder.length) + "' + [IO.Path]::PathSeparator + ";
}
/** `text` as one sh word: inside single quotes, with each `'` written as `'\''`. */
function shQuote(text) {
    //@ type i nat
    // The sh quoting turns each path or value into one sh word that sh reads back as exactly that text
    //@ ensures forall(p: string, readShWord(\result, p).ok && readShWord(\result, p).text === text)
    // Note: the exact word, which the PATH line's proof builds on.
    //@ ensures \result === "'" + shQuotedPrefix(text, text.length) + "'"
    let out = "'";
    let i = 0;
    while (i < text.length) {
        //@ invariant i <= text.length
        //@ invariant out === "'" + shQuotedPrefix(text, i)
        //@ decreases text.length - i
        const c = text.slice(i, i + 1);
        if (c === "'")
            out = out + "'\\''";
        else
            out = out + c;
        i = i + 1;
    }
    return out + "'";
}
/** `text` as one PowerShell string: inside single quotes, with each quote written twice. */
function powershellQuote(text) {
    //@ type i nat
    // The PowerShell quoting turns each path or value into one string that PowerShell reads back as exactly that text
    //@ ensures forall(s: string, forall(p: string, readPowershellExpression(\result, s, p).ok && readPowershellExpression(\result, s, p).text === text))
    // Note: the exact string, which the PATH line's proof builds on.
    //@ ensures \result === "'" + powershellQuotedPrefix(text, text.length) + "'"
    let out = "'";
    let i = 0;
    while (i < text.length) {
        //@ invariant i <= text.length
        //@ invariant out === "'" + powershellQuotedPrefix(text, i)
        //@ decreases text.length - i
        const c = text.slice(i, i + 1);
        if (isPowershellQuote(c))
            out = out + c + c;
        else
            out = out + c;
        i = i + 1;
    }
    return out + "'";
}
/** The sh line that puts `folders` first on PATH, in order, before the PATH the shell had. */
function shPathLine(folders) {
    //@ type k nat
    //@ requires folders.length > 0
    // The PATH line puts the given folders first, in order, and keeps the PATH the shell had after them
    //@ ensures forall(p: string, readShPathLine(\result, p).ok && readShPathLine(\result, p).text === folders.join(":") + ":" + p)
    let out = "export PATH=";
    let k = 0;
    while (k < folders.length) {
        //@ invariant k <= folders.length
        //@ invariant out === shPathPrefix(folders, k)
        //@ decreases folders.length - k
        if (k > 0)
            out = out + ":";
        out = out + shQuote(folders[k]);
        k = k + 1;
    }
    return out + ":\"$PATH\"";
}
/** The PowerShell line that puts `folders` first on PATH, in order, before the PATH the shell had. */
function powershellPathLine(folders) {
    //@ type k nat
    //@ requires folders.length > 0
    // The PATH line puts the given folders first, in order, and keeps the PATH the shell had after them
    //@ ensures forall(s: string, forall(p: string, readPowershellPathLine(\result, s, p).ok && readPowershellPathLine(\result, s, p).text === folders.join(s) + s + p))
    let out = "$env:PATH = ";
    let k = 0;
    while (k < folders.length) {
        //@ invariant k <= folders.length
        //@ invariant out === powershellPathPrefix(folders, k)
        //@ decreases folders.length - k
        out = out + powershellQuote(folders[k]) + " + [IO.Path]::PathSeparator + ";
        k = k + 1;
    }
    return out + "$env:PATH";
}
// The spot functions: exact answers, each proved from the contracts above alone, and each run by shell-words.test.ts.
// They sit here, beside the helpers their contracts name: lsc 0.6.6 writes an imported function's contract into another
// module with those helpers unqualified and without their module, so a spot in shell-words.test.ts can't build.
// pdd_spot: an apostrophe ends the quotes, adds an escaped apostrophe and starts them again.
//@ ensures \result === "'it'\\''s'"
function spotShQuoteApostrophe() {
    return shQuote("it's");
}
// pdd_spot: an empty value is still one word, two quotes.
//@ ensures \result === "''"
function spotShQuoteEmpty() {
    return shQuote("");
}
// pdd_spot: a right single quotation mark, which PowerShell reads as a quote, is written twice.
//@ ensures \result === "'a’’b'"
function spotPowershellQuoteSmartQuote() {
    return powershellQuote("a’b");
}
// pdd_spot: sh reads the PATH line as the folders first, in order, then the PATH it had.
//@ ensures \result === "/a b:/c:/usr/bin"
function spotShPathLineOrder() {
    const line = shPathLine(["/a b", "/c"]);
    const reading = readShPathLine(line, "/usr/bin");
    return reading.ok ? reading.text : "refused";
}
// pdd_spot: PowerShell reads its PATH line as the folders first, in order, each followed by the separator, then the PATH it had.
//@ ensures \result === "C:/a;D:/b;C:/Windows"
function spotPowershellPathLineOrder() {
    const line = powershellPathLine(["C:/a", "D:/b"]);
    const reading = readPowershellPathLine(line, ";", "C:/Windows");
    return reading.ok ? reading.text : "refused";
}
// pdd_spot: sh reads a quoted value with an apostrophe and a space back exactly.
//@ ensures \result === "a'b c"
function spotShQuoteRoundTrip() {
    const word = shQuote("a'b c");
    const reading = readShWord(word, "/p");
    return reading.ok ? reading.text : "refused";
}
// pdd_spot: PowerShell reads a quoted value with smart quotes back exactly.
//@ ensures \result === "O‘Neil’s"
function spotPowershellQuoteRoundTrip() {
    const word = powershellQuote("O‘Neil’s");
    const reading = readPowershellExpression(word, ";", "C:/x");
    return reading.ok ? reading.text : "refused";
}
// pdd_spot: one folder is enough for an sh PATH line.
//@ ensures \result === "/x:/usr/bin"
function spotShPathLineOneFolder() {
    const line = shPathLine(["/x"]);
    const reading = readShPathLine(line, "/usr/bin");
    return reading.ok ? reading.text : "refused";
}
// pdd_spot: one folder is enough for a PowerShell PATH line.
//@ ensures \result === "C:/x;C:/Windows"
function spotPowershellPathLineOneFolder() {
    const line = powershellPathLine(["C:/x"]);
    const reading = readPowershellPathLine(line, ";", "C:/Windows");
    return reading.ok ? reading.text : "refused";
}
// pdd_spot: the sh reader refuses an unquoted space, which a shell would split on.
//@ ensures \result === false
function spotShReaderRefusesSpace() {
    return readShWord("a b", "").ok;
}
// pdd_spot: the sh PATH line reader refuses a line that sets another variable.
//@ ensures \result === false
function spotShPathLineReaderRefusesOtherLine() {
    return readShPathLine("export PATHS='/x'", "/usr/bin").ok;
}
// pdd_spot: the PowerShell PATH line reader refuses a line that sets another variable.
//@ ensures \result === false
function spotPowershellPathLineReaderRefusesOtherLine() {
    return readPowershellPathLine("$env:PATHS = '/x'", ";", "C:/Windows").ok;
}
// pdd_spot: the sh reader reads a quoted word, a colon and "$PATH" as the shell does.
//@ ensures \result === "x:/p"
function spotShReaderPath() {
    return readShWord("'x':\"$PATH\"", "/p").text;
}
return { readShFrom, readShWord, readShPathLine, isPowershellQuote, readPowershellFrom, readPowershellExpression, readPowershellPathLine, shQuotedPrefix, powershellQuotedPrefix, shPathPrefix, powershellPathPrefix, shQuote, powershellQuote, shPathLine, powershellPathLine, spotShQuoteApostrophe, spotShQuoteEmpty, spotPowershellQuoteSmartQuote, spotShPathLineOrder, spotPowershellPathLineOrder, spotShQuoteRoundTrip, spotPowershellQuoteRoundTrip, spotShPathLineOneFolder, spotPowershellPathLineOneFolder, spotShReaderRefusesSpace, spotShPathLineReaderRefusesOtherLine, spotPowershellPathLineReaderRefusesOtherLine, spotShReaderPath };
})();

// backends/layout.ts
const module_backends_layout = (() => {
const { shQuote } = module_shell_words;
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
/**
 * The command that runs one entry of a unit's crosscheck harness (`field` of its manifest.json, such as `run_model`), in
 * `folder`, or in `legacy`, where the earlier layout kept it, when only that one is there.
 */
const crosscheckCommand = (field, folder, legacy) => ({
    argv: ["sh", "-c", [
            `d=${shQuote(folder)}; [ -d "$d" ] || [ ! -d ${shQuote(legacy)} ] || d=${shQuote(legacy)}`,
            'cd "$d"',
            `exec node -e ${shQuote(`const { ${field}: [command, ...args] } = JSON.parse(require('node:fs').readFileSync('manifest.json', 'utf8')); process.exit(require('node:child_process').spawnSync(command, args, { stdio: 'inherit' }).status ?? 1)`)}`,
        ].join("\n")],
});
/** Where an in-place backend's contract for a unit goes: on the function itself, in the unit's own source file. */
const unitSource = "<the unit's own source file>";
/** An in-place backend's root: the crate, package, library or project the unit's code is in, by its placeholder (`<crate>`, `<package>`, ...). */
const isUnitPackage = (root) => /^<[a-z]+>$/.test(root);
return { modelRoot, legacyRoot, modelFolderShell, crosscheckCommand, unitSource, isUnitPackage };
})();

// path-rules.ts
const module_path_rules = (() => {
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
 * itself, undefined for a path outside it, and otherwise the same names with `/` between them. A path is outside when it
 * is absolute, or its first name, up to the system's separator, is `..`. On POSIX a backslash is part of a name, so a
 * file named `..\a.c` is inside and keeps its key. Whether a write may leave a folder is a different question, which the
 * folder rule answers.
 * The proof reads strings as Unicode characters and Node as UTF-16 code units; they agree on well-formed strings with
 * either separator.
 */
function fromRelative(relativePath, isAbsolute, separator) {
    //@ type at nat
    //@ requires separator === "/" || separator === "\\"
    // A path as a repository shows it is . for the folder itself, nothing for a path that is absolute or whose first name up to the system's separator is .., and otherwise its names with / for the separator
    //@ ensures relativePath === "" ==> \result === "."
    //@ ensures relativePath !== "" && (isAbsolute || relativePath === ".." || relativePath.slice(0, 3) === ".." + separator) ==> \result === undefined
    //@ ensures relativePath !== "" && !isAbsolute && relativePath !== ".." && relativePath.slice(0, 3) !== ".." + separator ==> \result === slashedPrefix(relativePath, separator, relativePath.length)
    if (relativePath === "")
        return ".";
    if (isAbsolute || relativePath === ".." || relativePath.slice(0, 3) === ".." + separator)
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
// pdd_spot: on POSIX, a backslash is part of a name, so a file whose name starts with ..\ is inside and keeps its name.
//@ ensures \result === "..\\a.c"
function spotBackslashNameOnPosix() {
    return fromRelative("..\\a.c", false, "/");
}
// pdd_spot: on Windows, a first name .. ended by \ is outside.
//@ ensures \result === undefined
function spotBackslashParentOnWindows() {
    return fromRelative("..\\a.c", false, "\\");
}
return { slashedPrefix, fromRelative, spotFolderItself, spotPosixPath, spotWindowsSeparator, spotDotDotNameInside, spotParentOutside, spotParentItselfOutside, spotAbsoluteOutside, spotBackslashNameOnPosix, spotBackslashParentOnWindows };
})();

// workflows/lib/printed-path.ts
const module_workflows_lib_printed_path = (() => {
/**
 * How an account prints a path a project chose, and text a tool wrote. It imports nothing, since the committed trust
 * gates carry it.
 */
/**
 * A path as an account prints it: as it is, unless it holds a control character a terminal acts on (C0, DEL or C1) or
 * starts with `"`. Then it is quoted as JSON writes a string, with DEL and each C1 control written as `\u00XX` too, so a
 * name can't drive the terminal, and no two paths print alike.
 */
function printedPath(path) {
    if (!/^"|[\u0000-\u001f\u007f-\u009f]/.test(path))
        return path;
    return JSON.stringify(path).replace(/[\u007f-\u009f]/g, char => `\\u${char.charCodeAt(0).toString(16).padStart(4, "0")}`);
}
/**
 * Text a tool wrote, in a log or its output, as a refusal or an account prints it: each C0 or C1 control as `\u{…}`,
 * since a terminal acts on it (ESC and U+009B start a sequence, a newline starts a line the tool never wrote). DEL is
 * left as it is: it starts no sequence, and JSON.stringify, which names a character a reader refuses, leaves it so too.
 */
const printedText = (text) => text.replace(/[\u0000-\u001f\u0080-\u009f]/g, char => `\\u{${char.charCodeAt(0).toString(16)}}`);
/**
 * The tail of what a tool wrote, as a refusal, an account or a message prints it: its line breaks (a line feed, or a
 * carriage return right before one, as Windows ends a line) and tabs as they are, so a compiler's lines stay lines, and
 * every other C0 or C1 control as `\u{…}`, as printedText writes it, since a terminal acts on it (ESC and U+009B start a
 * sequence, any other carriage return writes over a line). DEL is left as it is, as printedText leaves it.
 */
const printedTail = (text) => text.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u0080-\u009f]|\r(?!\n)/g, char => `\\u{${char.charCodeAt(0).toString(16)}}`);
return { printedPath, printedText, printedTail };
})();

// workflows/lib/repository-paths.ts
const module_workflows_lib_repository_paths = (() => {
/**
 * Paths as a repository names them, for comparing and showing them alike on every system: the real path of a file,
 * and its path from the repository's real top with `/` between names. The trust accounts and the spec-quality gate
 * read paths through these, so a link, a name in another case, or a Windows 8.3 short name is one file to them. It
 * imports only Node's own modules, the pure path rules and printed-path.ts, since the committed trust gate carries it.
 */
const { fromRelative } = module_path_rules;
const { printedPath } = module_workflows_lib_printed_path;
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
 * is outside: the path between them is absolute, or its first name, up to the system's separator, is `..`. On POSIX a
 * backslash is part of a name, so a file named `..\a.c` keeps its repository path. Every spelling of one file (through
 * a link, in another case on a case-blind file system, or by its Windows 8.3 short name) gives one repository path, so
 * a trust account compares and shows them alike.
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
 * outside `root`, as repositoryPath counts it. A tool that must not act through a link (mutate writes only to a file
 * reached through none) names files by this, never by their real path, which would name the link's target instead.
 */
function pathFrom(root, path) {
    const from = relative(resolve(root), resolve(path));
    return (fromRelative(from, isAbsolute(from), sep) ?? path);
}
/**
 * How a trust account names `path` in what it prints: its repository path; else, for a path that isn't there to
 * resolve, its path from `root` as written. Either is printed as printedPath gives it.
 */
const shownPath = (root, path) => printedPath(repositoryPath(root, path) ?? pathFrom(root, path));
return { realPathAsStored, repositoryPath, pathFrom, shownPath };
})();

// backends/trust-kit/c-comments.ts
const module_backends_trust_kit_c_comments = (() => {
/**
 * Which characters of a C source are comments, literal contents and preprocessor lines, as every C dialect gcc and clang
 * lex reads them alike. Dialects disagree on what decides a comment: GNU C reads raw strings (`R"x(...)x"`), ISO C
 * before C23 reads trigraphs (`??/` is a backslash), and C23 reads a quote inside a number as a digit separator
 * (`1'000`) where C before it reads a character constant. The gates can't tell which dialect a build compiles, so the
 * source is read once as each of ISO C17, GNU C17, ISO C23 and GNU C23, and a comment counts only where all four read
 * the same one: a TRUSTED comment can't be forged in a literal one dialect sees, nor hidden in one. gcc's and clang's
 * versions also disagree on whether `$`, a character past ASCII or a universal character name goes on in an identifier
 * or a number; where a raw string or a C23 number turns on one, a reading stops, and no comment after it counts. It
 * imports nothing, since the committed trust gate carries it.
 */
/** ISO C17, GNU C17, ISO C23 and GNU C23, as gcc and clang read them. */
const cDialects = [
    { std: "c17", trigraphs: true, rawStrings: false, digitSeparators: false },
    { std: "gnu17", trigraphs: false, rawStrings: true, digitSeparators: false },
    { std: "c23", trigraphs: false, rawStrings: false, digitSeparators: true },
    { std: "gnu23", trigraphs: false, rawStrings: true, digitSeparators: true },
];
/** In a reading's `blanks`, the bit that says the code blanks a character, and the bit that says the uncommented text does. */
const blankCode = 1;
const blankComment = 2;
const trigraphs = { "=": "#", "/": "\\", "'": "^", "(": "[", ")": "]", "!": "|", "<": "{", ">": "}", "-": "~" };
const identifierChar = (char) => char !== undefined && /[A-Za-z0-9_]/.test(char);
/**
 * Whether gcc and clang may differ, by version and dialect, on whether `char` (with `next` after it) goes on in an
 * identifier or a number: `$`, a character past ASCII, or the backslash of a universal character name.
 */
const unsettledChar = (char, next) => char !== undefined && (char === "$" || char > "\x7f" || (char === "\\" && next !== undefined && "uUN".includes(next)));
/** How many characters the newline at `index` of `text` takes: `\r\n` two, a lone `\r` or `\n` one, anything else none. */
const newlineWidth = (text, index) => text[index] === "\r" ? (text[index + 1] === "\n" ? 2 : 1) : text[index] === "\n" ? 1 : 0;
/**
 * `text` after translation phases 1 and 2 as `dialect` performs them with `lexer`'s line splices: each trigraph one
 * character where the dialect reads trigraphs, each newline (`\r\n`, `\r` or `\n`) one `\n`, and each backslash before
 * a newline gone with the newline. `at[k]` is where logical character k starts in `text`, and `at[chars.length]` is the
 * text's length.
 */
function logicalChars(text, dialect, lexer) {
    // The logical text is the text's own runs between what phases 1 and 2 replace, so it takes no more than one copy.
    const runs = [];
    let copied = 0;
    const replace = (from, to, by) => {
        runs.push(text.slice(copied, from), by);
        copied = to;
    };
    const at = new Uint32Array(text.length + 1);
    let count = 0;
    let index = 0;
    while (index < text.length) {
        const replaced = dialect.trigraphs && text.startsWith("??", index) ? trigraphs[text[index + 2] ?? ""] : undefined;
        const char = replaced ?? text[index];
        const width = replaced === undefined ? 1 : 3;
        if (char === "\\") {
            let after = index + width;
            if (lexer !== "iso")
                while (text[after] === " " || text[after] === "\t" || text[after] === "\v" || text[after] === "\f")
                    after++;
            const newline = lexer === "clang" && text[after] === "\n" && text[after + 1] === "\r" ? 2 : newlineWidth(text, after);
            if (newline > 0) {
                replace(index, after + newline, "");
                index = after + newline;
                continue;
            }
        }
        at[count++] = index;
        const newline = newlineWidth(text, index);
        if (replaced !== undefined)
            replace(index, index + width, replaced);
        else if (newline > 0 && text[index] !== "\n")
            replace(index, index + newline, "\n");
        index += newline || width;
    }
    runs.push(text.slice(copied));
    at[count] = text.length;
    return { chars: runs.join(""), at: at.subarray(0, count + 1) };
}
/**
 * Where the delimiter of a raw string whose opening quote ends at `open` ends, as `lexer` reads it in `text` as written:
 * at the `(` after up to 16 characters the lexer takes in a delimiter (printable ASCII but space, `(`, `)` and a
 * backslash, and for gcc but `$`, `@` and a backtick), or undefined when no `(` follows them.
 */
function rawDelimiterEnd(text, open, lexer) {
    let end = open;
    while (end - open < 16 && end < text.length && text[end] > " " && text[end] < "\x7f" && !"()\\".includes(text[end]) && (lexer === "clang" || !"$@`".includes(text[end])))
        end++;
    return text[end] === "(" ? end : undefined;
}
/**
 * `text` as `dialect` lexes it, with `lexer`'s line splices and raw-string delimiters. A
 * preprocessor line (a `#`, or its digraph `%:`, first on its logical line, block comments aside) is blanked in the code
 * to the newline that ends it, and its comments are neither recorded nor blanked in the uncommented text, as the gates
 * have always read it.
 */
function readC(text, dialect, lexer) {
    const blanks = new Uint8Array(text.length);
    const comments = [];
    const { chars, at } = logicalChars(text, dialect, lexer);
    const blank = (from, to, isComment) => {
        for (let index = from; index < to; index++) {
            if (text[index] === "\n" || text[index] === "\r")
                continue;
            blanks[index] |= isComment ? blankCode | blankComment : blankCode;
        }
    };
    // Where the contents of a literal that opened just before `k` on `quote` end, at its closing quote, or at the newline
    // (or the text's end) where no quote closes it; and where the literal ends. A backslash escapes the next character.
    const closeQuote = (k, quote) => {
        while (k < chars.length && chars[k] !== "\n") {
            if (chars[k] === "\\")
                k += 2;
            else if (chars[k] === quote)
                return { contents: k, end: k + 1 };
            else
                k++;
        }
        const end = Math.min(k, chars.length);
        return { contents: end, end };
    };
    // Whether gcc and clang may differ on whether an identifier ends before logical character k: after an unsettled
    // character, or after a universal character name (`\u00e9`, `\U000000e9`, or `\N{...}` and `\u{...}` closing on `}`).
    const unsettledBefore = (k) => unsettledChar(chars[k - 1], chars[k]) || chars[k - 1] === "}" || /\\(?:u[0-9A-Fa-f]{4}|U[0-9A-Fa-f]{8})$/.test(chars.slice(Math.max(0, k - 10), k));
    let k = 0;
    let lineStart = true;
    let directive = -1;
    const endDirective = (end) => {
        if (directive >= 0)
            blank(at[directive], end, false);
        directive = -1;
    };
    while (k < chars.length) {
        const char = chars[k];
        const next = chars[k + 1];
        if (char === "\n") {
            endDirective(at[k]);
            lineStart = true;
            k++;
            continue;
        }
        if (char === " " || char === "\t" || char === "\r" || char === "\v" || char === "\f") {
            k++;
            continue;
        }
        if (char === "/" && next === "/") {
            let end = k;
            while (end < chars.length && chars[end] !== "\n")
                end++;
            if (directive < 0) {
                comments.push({ start: at[k], end: at[end] });
                blank(at[k], at[end], true);
            }
            k = end;
            continue;
        }
        if (char === "/" && next === "*") {
            let end = k + 2;
            while (end < chars.length && !(chars[end] === "*" && chars[end + 1] === "/"))
                end++;
            end = Math.min(end + 2, chars.length);
            if (directive < 0)
                blank(at[k], at[end], true);
            k = end;
            continue; // a block comment is white space: a # after it still opens a preprocessor line
        }
        if (lineStart && (char === "#" || (char === "%" && next === ":"))) {
            directive = k;
            lineStart = false;
            k += char === "#" ? 1 : 2;
            continue;
        }
        lineStart = false;
        // Where whether a raw string or a number starts turns on a character gcc and clang may differ on, the reading stops:
        // it records no comment and blanks nothing from there on, so the readings agree on none.
        const rawPrefix = dialect.rawStrings ? /^(?:u8|u|U|L)?R"/.exec(chars.slice(k, k + 4)) : null;
        if ((rawPrefix !== null || (dialect.digitSeparators && /[0-9]/.test(char))) && unsettledBefore(k))
            return { blanks, comments };
        const raw = rawPrefix !== null && !identifierChar(chars[k - 1]) ? rawPrefix : null;
        if (raw !== null) {
            // A raw string undoes phases 1 and 2: its delimiter, and the first `)delimiter"` that ends it, are read in the text
            // as written. gcc and clang both read one whose delimiter they refuse up to the next quote.
            const open = at[k + raw[0].length - 1] + 1;
            const delimiterEnd = rawDelimiterEnd(text, open, lexer);
            const close = delimiterEnd === undefined ? "\"" : `)${text.slice(open, delimiterEnd)}"`;
            const closing = text.indexOf(close, delimiterEnd ?? open);
            const end = closing < 0 ? text.length : closing + close.length;
            blank(open, closing < 0 ? end : end - 1, false);
            while (k < chars.length && at[k] < end)
                k++;
            continue;
        }
        if (char === "\"" || char === "'") {
            const { contents, end } = closeQuote(k + 1, char);
            blank(at[k + 1], at[contents], false);
            k = end;
            continue;
        }
        // A number: a digit outside an identifier, or a dot and a digit; in C23 a quote between its characters is a separator.
        if ((/[0-9]/.test(char) && !identifierChar(chars[k - 1])) || (char === "." && /[0-9]/.test(next ?? ""))) {
            k++;
            for (;;) {
                const c = chars[k];
                if (c === undefined)
                    break;
                if (dialect.digitSeparators && unsettledChar(c, chars[k + 1]))
                    return { blanks, comments };
                if (/[eEpP]/.test(c) && (chars[k + 1] === "+" || chars[k + 1] === "-"))
                    k += 2;
                else if (/[0-9A-Za-z_.]/.test(c))
                    k++;
                else if (dialect.digitSeparators && c === "'" && identifierChar(chars[k + 1]))
                    k += 2;
                else
                    break;
            }
            continue;
        }
        k++;
    }
    endDirective(text.length);
    return { blanks, comments };
}
/** The comments of `agreed` that `reading` records too, from the same slash to the same newline; both lists in the order they start. */
function agreedComments(agreed, reading) {
    let next = 0;
    return agreed.filter(({ start, end }) => {
        while (next < reading.length && reading[next].start < start)
            next++;
        return next < reading.length && reading[next].start === start && reading[next].end === end;
    });
}
/** `text` with each UTF-16 code unit whose `blanks` have `bit` blanked to a space, run by run. */
function blankedText(text, blanks, bit) {
    const runs = [];
    let index = 0;
    while (index < text.length) {
        const blanked = (blanks[index] & bit) !== 0;
        let end = index + 1;
        while (end < text.length && ((blanks[end] & bit) !== 0) === blanked)
            end++;
        runs.push(blanked ? " ".repeat(end - index) : text.slice(index, end));
        index = end;
    }
    return runs.join("");
}
/**
 * `text` with comments and literal contents blanked to spaces (newlines kept) and C's preprocessor lines blanked too;
 * the same with only the comments blanked; and its line comments, each with the 1-based line it starts on (`\r\n`, `\r`
 * and `\n` each end a line). Each dialect is read three times, with gcc's lexer, clang's and the standard's bare line
 * splices. A character is blanked only where every reading blanks it, and a line comment counts only where every
 * reading reads it from the same slash to the same newline.
 */
function maskC(text) {
    // The readings are agreed one at a time, so only the one being read is held beside what they agree on so far: a byte
    // per UTF-16 code unit, however many dialects there are.
    const blanks = new Uint8Array(text.length).fill(blankCode | blankComment);
    let agreed;
    for (const dialect of cDialects) {
        for (const lexer of ["iso", "gcc", "clang"]) {
            const reading = readC(text, dialect, lexer);
            for (let index = 0; index < text.length; index++)
                blanks[index] &= reading.blanks[index];
            agreed = agreed === undefined ? reading.comments : agreedComments(agreed, reading.comments);
        }
    }
    const code = blankedText(text, blanks, blankCode);
    const uncommented = blankedText(text, blanks, blankComment);
    let line = 1;
    let counted = 0;
    const comments = agreed.map(({ start, end }) => {
        for (; counted < start; counted++)
            if (text[counted] === "\r" || (text[counted] === "\n" && text[counted - 1] !== "\r"))
                line++;
        return { line, text: text.slice(start, end) };
    });
    return { code, uncommented, comments };
}
return { cDialects, readC, maskC };
})();

// backends/trust-kit/trust-mask-rules.ts
const module_backends_trust_kit_trust_mask_rules = (() => {
/**
 * The masking the trust gates read a source by, as functions of plain values: which characters of a TypeScript, C or C#
 * source are comments, literal contents and code, and which lines of C# code hold only attributes. `sites.ts` passes
 * the text in and builds its SourceText from what comes back.
 *
 * The functions marked "a rule" state a scan as a recursive definition. The contracts use them; the masking calls only
 * tokenKindRule and charLiteralRule, whose recursion is a few characters deep, and scans the rest with loops, since a
 * recursion as deep as a source is long would outgrow Node's stack.
 */
/** Whether `c` is one ASCII hexadecimal digit. */
function isHexDigit(c) {
    // Note: the rule itself, so a proof that imports this file can apply it to a given character.
    //@ ensures \result <==> (c.length === 1 && (c >= "0" && c <= "9" || c >= "A" && c <= "F" || c >= "a" && c <= "f"))
    return c.length === 1 && (c >= "0" && c <= "9" || c >= "A" && c <= "F" || c >= "a" && c <= "f");
}
/** Whether `c` is one octal digit. */
function isOctalDigit(c) {
    // Note: the rule itself, so a proof that imports this file can apply it to a given character.
    //@ ensures \result <==> (c.length === 1 && c >= "0" && c <= "7")
    return c.length === 1 && c >= "0" && c <= "7";
}
/** A rule: how many characters from `k` on, at most `most`, are hexadecimal digits (`hex`) or else octal digits. */
function digitsRule(text, k, most, hex) {
    //@ type k nat
    //@ type most nat
    //@ decreases most
    if (most === 0)
        return 0;
    const c = text.slice(k, k + 1);
    if (hex ? isHexDigit(c) : isOctalDigit(c))
        return 1 + digitsRule(text, k + 1, most - 1, hex);
    return 0;
}
/** A rule: the first index at or after `k` where `text` holds `needle`, or -1 when none does. */
function findRule(text, needle, k) {
    //@ type k nat
    //@ decreases text.length + 1 - k
    if (k + needle.length > text.length)
        return 0 - 1;
    if (text.slice(k, k + needle.length) === needle)
        return k;
    return findRule(text, needle, k + 1);
}
/**
 * Whether `c` ends a line: a line feed, and in TypeScript (not `cLike`) a line or paragraph separator (U+2028, U+2029)
 * too, as TypeScript ends a comment and counts its lines. (sites.ts makes C#'s other line ends line feeds before it masks.)
 */
function isLineBreak(c, cLike) {
    // Note: the rule itself, so a loop that calls it can read it.
    //@ ensures \result === isLineBreak(c, cLike)
    return c === "\n" || (!cLike && (c === "\u2028" || c === "\u2029"));
}
/** A rule: where the line that holds `k` ends: the first line break (isLineBreak) from `k` on, or the end of the text. */
function lineEndRule(text, cLike, k) {
    //@ type k nat
    //@ decreases text.length - k
    if (k >= text.length)
        return text.length;
    if (isLineBreak(text.slice(k, k + 1), cLike))
        return k;
    return lineEndRule(text, cLike, k + 1);
}
/** A rule: where a C preprocessor line read from `e` ends: the first newline from `e` on that no backslash (or backslash and `\r`) continues, or the end of the text. */
function directiveEndRule(text, e) {
    //@ type e nat
    //@ decreases text.length - e
    if (e >= text.length)
        return text.length;
    if (text.slice(e, e + 1) === "\n" && text.slice(e - 1, e) !== "\\" && !(text.slice(e - 1, e) === "\r" && text.slice(e - 2, e - 1) === "\\"))
        return e;
    return directiveEndRule(text, e + 1);
}
/** A rule: how many double quotes run from `k`. */
function quoteRunRule(text, k) {
    //@ type k nat
    //@ decreases text.length - k
    if (k >= text.length || text.slice(k, k + 1) !== "\"")
        return 0;
    return 1 + quoteRunRule(text, k + 1);
}
/** A rule: the first index at or after `k` where `n` double quotes run, or -1 when none does. */
function quotesFromRule(text, n, k) {
    //@ type k nat
    //@ decreases text.length + 1 - k
    if (k + n > text.length)
        return 0 - 1;
    if (quoteRunRule(text, k) >= n)
        return k;
    return quotesFromRule(text, n, k + 1);
}
/** A rule: where a C# verbatim literal ends, read from `j`: past the first quote that no second quote doubles, or the end of the text. */
function verbatimEndRule(text, j) {
    //@ type j nat
    //@ decreases text.length - j
    if (j >= text.length)
        return text.length;
    if (text.slice(j, j + 1) === "\"" && text.slice(j + 1, j + 2) !== "\"")
        return j + 1;
    if (text.slice(j, j + 1) === "\"")
        return verbatimEndRule(text, j + 2);
    return verbatimEndRule(text, j + 1);
}
/** A rule: where a literal on `quote` ends, read from `j`: past the first quote (or newline, unless the quote is a backtick) no backslash escapes, or the end of the text. */
function closeQuoteRule(text, quote, j) {
    //@ type j nat
    //@ decreases text.length - j
    if (j >= text.length)
        return text.length;
    const c = text.slice(j, j + 1);
    if (c === quote || (quote !== "`" && c === "\n"))
        return j + 1;
    if (c === "\\")
        return closeQuoteRule(text, quote, j + 2);
    return closeQuoteRule(text, quote, j + 1);
}
/** A rule: how many line breaks (isLineBreak) the first `n` characters of `text` hold. */
function newlinesBefore(text, cLike, n) {
    //@ type n nat
    //@ decreases n
    if (n === 0)
        return 0;
    return newlinesBefore(text, cLike, n - 1) + (isLineBreak(text.slice(n - 1, n), cLike) ? 1 : 0);
}
/**
 * A rule: the length of the C or C# character literal that opens at `at`, or 0 when none does: one character, or a
 * backslash and an escape (x and 1 to 4 hexadecimal digits, u and 4, 1 to 3 octal digits, or any one character but a
 * newline), between quotes, as `/^'(?:\\(?:x[0-9A-Fa-f]{1,4}|u[0-9A-Fa-f]{4}|[0-7]{1,3}|[^\n])|[^\\'\n])'/` reads it.
 */
function charLiteralRule(text, at) {
    //@ type at nat
    // Note: the rule itself, and what the masking needs of it besides: a literal is at least a quote, a character and a quote, inside the text.
    //@ ensures \result === charLiteralRule(text, at)
    //@ ensures \result === 0 || (\result >= 3 && at + \result <= text.length)
    if (text.slice(at, at + 1) !== "'")
        return 0;
    const first = text.slice(at + 1, at + 2);
    if (first !== "\\")
        return first.length === 1 && first !== "'" && first !== "\n" && text.slice(at + 2, at + 3) === "'" ? 3 : 0;
    const escape = text.slice(at + 2, at + 3);
    const hexDigits = digitsRule(text, at + 3, 4, true);
    if (escape === "x" && hexDigits >= 1 && text.slice(at + 3 + hexDigits, at + 4 + hexDigits) === "'")
        return 4 + hexDigits;
    if (escape === "u" && hexDigits === 4 && text.slice(at + 7, at + 8) === "'")
        return 8;
    const octal = digitsRule(text, at + 2, 3, false);
    if (octal >= 1 && text.slice(at + 2 + octal, at + 3 + octal) === "'")
        return 3 + octal;
    return escape.length === 1 && escape !== "\n" && text.slice(at + 3, at + 4) === "'" ? 4 : 0;
}
/** Whether a C# verbatim or interpolated verbatim literal opens at `at`: `@`, `$` or two of them, then a quote, with an `@` among the first three characters. */
function opensVerbatim(text, at) {
    //@ type at nat
    // Note: the rule itself, so the masking's proof can read where the literal's quote is.
    //@ ensures \result <==> ((text.slice(at, at + 1) === "@" || text.slice(at, at + 1) === "$") && (text.slice(at + 1, at + 2) === "\"" || ((text.slice(at + 1, at + 2) === "@" || text.slice(at + 1, at + 2) === "$") && text.slice(at + 2, at + 3) === "\"")) && (text.slice(at, at + 1) === "@" || text.slice(at + 1, at + 2) === "@" || text.slice(at + 2, at + 3) === "@"))
    const a = text.slice(at, at + 1);
    const b = text.slice(at + 1, at + 2);
    const c = text.slice(at + 2, at + 3);
    const shaped = (a === "@" || a === "$") && (b === "\"" || ((b === "@" || b === "$") && c === "\""));
    return shaped && (a === "@" || b === "@" || c === "@");
}
/**
 * A rule: which kind of token of `text` starts at `k`, `lineStart` saying whether only spaces and tabs come before it on
 * its line: 0 a newline, 1 a space or tab that opens a line, 2 a line comment, 3 a block comment, 4 a C preprocessor
 * line, 5 a C# raw string, 6 a C# verbatim string, 7 an ordinary string (or a string or template in TypeScript), 8 a C
 * or C# character literal, 9 any other one character.
 */
function tokenKindRule(text, k, cLike, csharp, lineStart) {
    //@ type k nat
    // Note: the rule itself, so the masking's proof can read which kind a token is.
    //@ ensures \result === tokenKindRule(text, k, cLike, csharp, lineStart)
    const c = text.slice(k, k + 1);
    const next = text.slice(k + 1, k + 2);
    if (c === "\n")
        return 0;
    if (lineStart && (c === " " || c === "\t"))
        return 1;
    if (c === "/" && next === "/")
        return 2;
    if (c === "/" && next === "*")
        return 3;
    if (cLike && lineStart && c === "#")
        return 4;
    if (csharp && text.slice(k, k + 3) === "\"\"\"")
        return 5;
    if (csharp && (c === "@" || c === "$") && opensVerbatim(text, k))
        return 6;
    if (c === "\"" || (!cLike && (c === "'" || c === "`")))
        return 7;
    if (c === "'" && charLiteralRule(text, k) > 0)
        return 8;
    return 9;
}
/**
 * A rule: the token of `text` that starts at `k`, `lineStart` saying whether only spaces and tabs come before it on its
 * line, of the kind tokenKindRule reads there: where it ends, which of its characters masking blanks (`from` to `to`),
 * whether it is a comment and a line comment, and whether the token after it starts a line.
 */
function spanRule(text, k, cLike, csharp, lineStart) {
    //@ type k nat
    const kind = tokenKindRule(text, k, cLike, csharp, lineStart);
    if (kind <= 1)
        return { end: k + 1, from: k, to: k, comment: false, lineComment: false, lineStart: true };
    if (kind === 2) {
        const lineEnd = lineEndRule(text, cLike, k);
        return { end: lineEnd, from: k, to: lineEnd, comment: true, lineComment: true, lineStart: text.slice(lineEnd - 1, lineEnd) === "\n" };
    }
    if (kind === 3) {
        const close = findRule(text, "*/", k + 2);
        const blockEnd = close >= 0 ? close + 2 : text.length;
        return { end: blockEnd, from: k, to: blockEnd, comment: true, lineComment: false, lineStart: text.slice(blockEnd - 1, blockEnd) === "\n" };
    }
    if (kind === 4) {
        const directive = directiveEndRule(text, k);
        return { end: directive, from: k, to: directive, comment: false, lineComment: false, lineStart: text.slice(directive - 1, directive) === "\n" };
    }
    if (kind === 5) {
        const quotes = quoteRunRule(text, k);
        const close = quotesFromRule(text, quotes, k + quotes);
        const raw = close >= 0 ? close + quotes : text.length;
        return { end: raw, from: k + 1, to: raw - 1, comment: false, lineComment: false, lineStart: text.slice(raw - 1, raw) === "\n" };
    }
    if (kind === 6) {
        const quoteAt = text.slice(k + 1, k + 2) === "\"" ? k + 1 : k + 2;
        const verbatim = verbatimEndRule(text, quoteAt + 1);
        return { end: verbatim, from: quoteAt + 1, to: verbatim - 1, comment: false, lineComment: false, lineStart: text.slice(verbatim - 1, verbatim) === "\n" };
    }
    if (kind === 7) {
        const quoted = closeQuoteRule(text, text.slice(k, k + 1), k + 1);
        return { end: quoted, from: k + 1, to: quoted - 1, comment: false, lineComment: false, lineStart: text.slice(quoted - 1, quoted) === "\n" };
    }
    if (kind === 8) {
        const literal = charLiteralRule(text, k);
        return { end: k + literal, from: k + 1, to: k + literal - 1, comment: false, lineComment: false, lineStart: text.slice(k + literal - 1, k + literal) === "\n" };
    }
    return { end: k + 1, from: k, to: k, comment: false, lineComment: false, lineStart: false };
}
/**
 * A rule: where the line comments masking records from `k` on start, reading the text one character at a time: inside a
 * token that ends at `tokenEnd`, a character starts nothing; past it, the next token starts, `lineStart` saying whether
 * only spaces and tabs come before it on its line.
 */
function lineCommentsRule(text, cLike, csharp, k, tokenEnd, lineStart) {
    //@ type k nat
    //@ decreases text.length - k
    if (k >= text.length)
        return [];
    if (k < tokenEnd)
        return lineCommentsRule(text, cLike, csharp, k + 1, tokenEnd, lineStart);
    const t = spanRule(text, k, cLike, csharp, lineStart);
    const rest = lineCommentsRule(text, cLike, csharp, k + 1, t.end, t.lineStart);
    return t.lineComment ? [k].concat(rest) : rest;
}
/**
 * A rule: the uncommented text from `k` on: each character of a comment token but a line break is a space, and every other
 * character is the text's own. `comment` says whether the token that ends at `tokenEnd` is a comment.
 */
function uncommentedRule(text, cLike, csharp, k, tokenEnd, lineStart, comment) {
    //@ type k nat
    //@ decreases text.length - k
    if (k >= text.length)
        return "";
    const c = text.slice(k, k + 1);
    if (k < tokenEnd)
        return (comment && !isLineBreak(c, cLike) ? " " : c) + uncommentedRule(text, cLike, csharp, k + 1, tokenEnd, lineStart, comment);
    const t = spanRule(text, k, cLike, csharp, lineStart);
    return (t.comment && !isLineBreak(c, cLike) ? " " : c) + uncommentedRule(text, cLike, csharp, k + 1, t.end, t.lineStart, t.comment);
}
/** The first index at or after `from` where `text` holds `needle`, or -1 when none does. */
function findFrom(text, needle, from) {
    //@ type from nat
    //@ type k nat
    // Note: the rule itself, and the facts of it the masking's proof reads.
    //@ ensures \result === findRule(text, needle, from)
    //@ ensures \result === 0 - 1 || (\result >= from && \result + needle.length <= text.length && text.slice(\result, \result + needle.length) === needle)
    let k = from;
    let found = false;
    while (!found && k + needle.length <= text.length) {
        //@ invariant k >= from
        //@ invariant found ==> (k + needle.length <= text.length && text.slice(k, k + needle.length) === needle)
        //@ invariant findRule(text, needle, k) === findRule(text, needle, from)
        //@ decreases text.length + 1 - k + (found ? 0 : 1)
        if (text.slice(k, k + needle.length) === needle)
            found = true;
        else
            k = k + 1;
    }
    return found ? k : 0 - 1;
}
/** Where the line that holds `from` ends, as lineEndRule reads it, scanned in a loop. */
function lineEnd(text, cLike, from) {
    //@ type from nat
    //@ type k nat
    //@ requires from <= text.length
    // Note: the rule itself, and the facts of it the masking's proof reads.
    //@ ensures \result === lineEndRule(text, cLike, from)
    //@ ensures \result >= from && \result <= text.length
    //@ ensures \result === text.length || isLineBreak(text.slice(\result, \result + 1), cLike)
    //@ ensures forall(i: nat, i >= from && i < \result ==> !isLineBreak(text.slice(i, i + 1), cLike))
    let k = from;
    let found = false;
    while (!found && k < text.length) {
        //@ invariant k >= from && k <= text.length
        //@ invariant lineEndRule(text, cLike, k) === lineEndRule(text, cLike, from)
        //@ invariant found ==> (k < text.length && isLineBreak(text.slice(k, k + 1), cLike))
        //@ invariant forall(i: nat, i >= from && i < k ==> !isLineBreak(text.slice(i, i + 1), cLike))
        //@ decreases text.length - k + (found ? 0 : 1)
        if (isLineBreak(text.slice(k, k + 1), cLike))
            found = true;
        else
            k = k + 1;
    }
    return found ? k : text.length;
}
/** Where a C preprocessor line that starts at `at` ends: at the first newline no backslash (or backslash and `\r`) continues, or at the end of the text. */
function directiveEnd(text, at) {
    //@ type at nat
    //@ type end nat
    //@ ensures \result === directiveEndRule(text, at)
    let end = at;
    let open = true;
    while (open && end < text.length) {
        //@ invariant end >= at
        //@ invariant open ==> directiveEndRule(text, end) === directiveEndRule(text, at)
        //@ invariant !open ==> end === directiveEndRule(text, at)
        //@ decreases text.length - end + (open ? 1 : 0)
        if (text.slice(end, end + 1) === "\n" && text.slice(end - 1, end) !== "\\" && !(text.slice(end - 1, end) === "\r" && text.slice(end - 2, end - 1) === "\\"))
            open = false;
        else
            end = end + 1;
    }
    return open ? text.length : end;
}
/** How many double quotes run from `at`. */
function quoteRun(text, at) {
    //@ type at nat
    //@ type n nat
    //@ ensures \result === quoteRunRule(text, at)
    let n = 0;
    let going = true;
    while (going && at + n < text.length) {
        //@ invariant going ==> n + quoteRunRule(text, at + n) === quoteRunRule(text, at)
        //@ invariant !going ==> n === quoteRunRule(text, at)
        //@ decreases text.length - (at + n) + (going ? 1 : 0)
        if (text.slice(at + n, at + n + 1) === "\"")
            n = n + 1;
        else
            going = false;
    }
    return n;
}
/** The first index at or after `from` where `n` double quotes run, or -1 when none does. */
function findQuotes(text, n, from) {
    //@ type n nat
    //@ type from nat
    //@ type k nat
    //@ ensures \result === quotesFromRule(text, n, from)
    let k = from;
    let found = false;
    while (!found && k + n <= text.length) {
        //@ invariant k >= from
        //@ invariant !found ==> quotesFromRule(text, n, k) === quotesFromRule(text, n, from)
        //@ invariant found ==> k === quotesFromRule(text, n, from)
        //@ decreases text.length + 1 - k + (found ? 0 : 1)
        if (quoteRun(text, k) >= n)
            found = true;
        else
            k = k + 1;
    }
    return found ? k : 0 - 1;
}
/** Where a C# verbatim literal ends whose opening quote is at `open`: past its closing quote, two quotes standing for one. */
function verbatimEnd(text, open) {
    //@ type open nat
    //@ type j nat
    //@ ensures \result === verbatimEndRule(text, open + 1)
    let j = open + 1;
    let going = true;
    while (going && j < text.length) {
        //@ invariant going ==> verbatimEndRule(text, j) === verbatimEndRule(text, open + 1)
        //@ invariant !going ==> (j < text.length && j + 1 === verbatimEndRule(text, open + 1))
        //@ decreases text.length + 1 - j + (going ? 1 : 0)
        if (text.slice(j, j + 1) === "\"" && text.slice(j + 1, j + 2) !== "\"")
            going = false;
        else
            j = j + (text.slice(j, j + 1) === "\"" ? 2 : 1);
    }
    return going ? text.length : j + 1;
}
/**
 * Where a literal on `quote` that opens at `at` ends: past its closing quote, a backslash escaping the next character; a
 * literal on a quote other than a backtick also ends at the end of its line, and any literal at the end of the text.
 */
function quoteEnd(text, at, quote) {
    //@ type at nat
    //@ type end nat
    //@ ensures \result === closeQuoteRule(text, quote, at + 1)
    let end = at + 1;
    let open = true;
    while (open && end < text.length) {
        //@ invariant open ==> closeQuoteRule(text, quote, end) === closeQuoteRule(text, quote, at + 1)
        //@ invariant !open ==> (end < text.length && end + 1 === closeQuoteRule(text, quote, at + 1))
        //@ decreases text.length + 1 - end + (open ? 1 : 0)
        const char = text.slice(end, end + 1);
        if (char === quote || (quote !== "`" && char === "\n"))
            open = false;
        else
            end = end + (char === "\\" ? 2 : 1);
    }
    return open ? text.length : end + 1;
}
/** The token of `text` that starts at `k`, as spanRule reads it, `lineStart` saying whether only spaces and tabs come before it on its line. */
function token(text, k, cLike, csharp, lineStart) {
    //@ type k nat
    //@ requires k < text.length
    // Note: the rule itself, and what the masking needs of it besides: a token ends past where it starts, and a line comment runs from its two slashes to the end of its line.
    //@ ensures \result.end === spanRule(text, k, cLike, csharp, lineStart).end && \result.from === spanRule(text, k, cLike, csharp, lineStart).from && \result.to === spanRule(text, k, cLike, csharp, lineStart).to
    //@ ensures \result.comment === spanRule(text, k, cLike, csharp, lineStart).comment && \result.lineComment === spanRule(text, k, cLike, csharp, lineStart).lineComment && \result.lineStart === spanRule(text, k, cLike, csharp, lineStart).lineStart
    //@ ensures \result.end >= k + 1
    //@ ensures \result.comment ==> (\result.from === k && \result.to === \result.end)
    //@ ensures \result.lineComment ==> (\result.from === k && \result.to === \result.end && \result.comment && \result.end <= text.length && text.slice(k, k + 2) === "//" && (\result.end === text.length || isLineBreak(text.slice(\result.end, \result.end + 1), cLike)) && forall(i: nat, i >= k && i < \result.end ==> !isLineBreak(text.slice(i, i + 1), cLike)))
    const kind = tokenKindRule(text, k, cLike, csharp, lineStart);
    if (kind <= 1)
        return { end: k + 1, from: k, to: k, comment: false, lineComment: false, lineStart: true };
    if (kind === 2) {
        const lineEndAt = lineEnd(text, cLike, k);
        return { end: lineEndAt, from: k, to: lineEndAt, comment: true, lineComment: true, lineStart: text.slice(lineEndAt - 1, lineEndAt) === "\n" };
    }
    if (kind === 3) {
        const close = findFrom(text, "*/", k + 2);
        const blockEnd = close >= 0 ? close + 2 : text.length;
        return { end: blockEnd, from: k, to: blockEnd, comment: true, lineComment: false, lineStart: text.slice(blockEnd - 1, blockEnd) === "\n" };
    }
    if (kind === 4) {
        const directive = directiveEnd(text, k);
        return { end: directive, from: k, to: directive, comment: false, lineComment: false, lineStart: text.slice(directive - 1, directive) === "\n" };
    }
    if (kind === 5) {
        const quotes = quoteRun(text, k);
        const close = findQuotes(text, quotes, k + quotes);
        const raw = close >= 0 ? close + quotes : text.length;
        return { end: raw, from: k + 1, to: raw - 1, comment: false, lineComment: false, lineStart: text.slice(raw - 1, raw) === "\n" };
    }
    if (kind === 6) {
        const quoteAt = text.slice(k + 1, k + 2) === "\"" ? k + 1 : k + 2;
        const verbatim = verbatimEnd(text, quoteAt);
        return { end: verbatim, from: quoteAt + 1, to: verbatim - 1, comment: false, lineComment: false, lineStart: text.slice(verbatim - 1, verbatim) === "\n" };
    }
    if (kind === 7) {
        const quoted = quoteEnd(text, k, text.slice(k, k + 1));
        return { end: quoted, from: k + 1, to: quoted - 1, comment: false, lineComment: false, lineStart: text.slice(quoted - 1, quoted) === "\n" };
    }
    if (kind === 8) {
        const literal = charLiteralRule(text, k);
        return { end: k + literal, from: k + 1, to: k + literal - 1, comment: false, lineComment: false, lineStart: text.slice(k + literal - 1, k + literal) === "\n" };
    }
    return { end: k + 1, from: k, to: k, comment: false, lineComment: false, lineStart: false };
}
/**
 * `text` with its comments and the contents of its string and character literals blanked to spaces (newlines kept), C's
 * preprocessor lines blanked too; the same with only the comments blanked; and its line comments. `cLike` is C or C#,
 * and `csharp` C# alone.
 */
function maskText(text, cLike, csharp) {
    // Masking keeps the text's length and every newline, changes a character only to a space, and blanks in the uncommented text only what it blanks in the code
    //@ ensures \result.code.length === text.length && \result.uncommented.length === text.length
    //@ ensures forall(i: nat, i < text.length ==> (\result.code.slice(i, i + 1) === text.slice(i, i + 1) || (\result.code.slice(i, i + 1) === " " && !isLineBreak(text.slice(i, i + 1), cLike))))
    //@ ensures forall(i: nat, i < text.length ==> (\result.uncommented.slice(i, i + 1) === text.slice(i, i + 1) || (\result.uncommented.slice(i, i + 1) === " " && \result.code.slice(i, i + 1) === " ")))
    // The uncommented text is the text with each comment the masking rule reads blanked to spaces, newlines kept, and nothing else changed
    //@ ensures \result.uncommented === uncommentedRule(text, cLike, csharp, 0, 0, true, false)
    // Masking records a line comment exactly where the masking rule starts one, so never inside a literal or another comment, with its line and where that line ends
    //@ ensures \result.starts.length === lineCommentsRule(text, cLike, csharp, 0, 0, true).length && \result.ends.length === \result.starts.length && \result.lines.length === \result.starts.length
    //@ ensures forall(c: nat, c < \result.starts.length ==> (\result.starts[c] === lineCommentsRule(text, cLike, csharp, 0, 0, true)[c] && \result.ends[c] === lineEndRule(text, cLike, lineCommentsRule(text, cLike, csharp, 0, 0, true)[c]) && \result.lines[c] === 1 + newlinesBefore(text, cLike, lineCommentsRule(text, cLike, csharp, 0, 0, true)[c])))
    // Each line comment that masking records runs from two slashes to the end of its line, and both masked texts blank it
    //@ ensures forall(c: nat, c < \result.starts.length ==> (\result.starts[c] >= 0 && \result.starts[c] < \result.ends[c] && \result.ends[c] <= text.length && text.slice(\result.starts[c], \result.starts[c] + 2) === "//" && (\result.ends[c] === text.length || isLineBreak(text.slice(\result.ends[c], \result.ends[c] + 1), cLike)) && forall(i: nat, i >= \result.starts[c] && i < \result.ends[c] ==> (!isLineBreak(text.slice(i, i + 1), cLike) && \result.code.slice(i, i + 1) === " " && \result.uncommented.slice(i, i + 1) === " "))))
    //@ type k nat
    //@ type line nat
    // Each masked text grows a character at a time in parts, joined onto what came before every 4096 characters: neither a
    // string node nor an array element is held a character.
    let codeDone = "";
    let plainDone = "";
    let codeParts = [];
    let plainParts = [];
    const starts = [];
    const ends = [];
    const lines = [];
    let line = 1;
    let lineStart = true;
    let tokenEnd = 0;
    let from = 0;
    let to = 0;
    let comment = false;
    let k = 0;
    while (k < text.length) {
        //@ invariant k <= text.length && (codeDone + codeParts.join("")).length === k && (plainDone + plainParts.join("")).length === k
        //@ invariant forall(i: nat, i < k ==> ((codeDone + codeParts.join("")).slice(i, i + 1) === text.slice(i, i + 1) || ((codeDone + codeParts.join("")).slice(i, i + 1) === " " && !isLineBreak(text.slice(i, i + 1), cLike))))
        //@ invariant forall(i: nat, i < k ==> ((plainDone + plainParts.join("")).slice(i, i + 1) === text.slice(i, i + 1) || ((plainDone + plainParts.join("")).slice(i, i + 1) === " " && (codeDone + codeParts.join("")).slice(i, i + 1) === " ")))
        //@ invariant ends.length === starts.length && lines.length === starts.length
        //@ invariant forall(c: nat, c < starts.length ==> (starts[c] >= 0 && starts[c] < k && starts[c] < ends[c] && ends[c] <= text.length && text.slice(starts[c], starts[c] + 2) === "//" && (ends[c] === text.length || isLineBreak(text.slice(ends[c], ends[c] + 1), cLike)) && forall(i: nat, i >= starts[c] && i < ends[c] ==> (!isLineBreak(text.slice(i, i + 1), cLike) && (i < k ==> ((codeDone + codeParts.join("")).slice(i, i + 1) === " " && (plainDone + plainParts.join("")).slice(i, i + 1) === " "))))))
        //@ invariant forall(c: nat, c < starts.length ==> (ends[c] <= k || (from === starts[c] && to === ends[c] && comment && tokenEnd === ends[c])))
        //@ invariant forall(c: nat, c < starts.length ==> ends[c] <= tokenEnd)
        //@ invariant line === 1 + newlinesBefore(text, cLike, k)
        //@ invariant (comment && k < tokenEnd) ==> (from <= k && to === tokenEnd)
        //@ invariant (plainDone + plainParts.join("")) + uncommentedRule(text, cLike, csharp, k, tokenEnd, lineStart, comment) === uncommentedRule(text, cLike, csharp, 0, 0, true, false)
        //@ invariant starts.length + lineCommentsRule(text, cLike, csharp, k, tokenEnd, lineStart).length === lineCommentsRule(text, cLike, csharp, 0, 0, true).length
        //@ invariant forall(c: nat, c < starts.length ==> starts[c] === lineCommentsRule(text, cLike, csharp, 0, 0, true)[c])
        //@ invariant forall(c: nat, c < lineCommentsRule(text, cLike, csharp, k, tokenEnd, lineStart).length ==> lineCommentsRule(text, cLike, csharp, k, tokenEnd, lineStart)[c] === lineCommentsRule(text, cLike, csharp, 0, 0, true)[starts.length + c])
        //@ invariant forall(c: nat, c < starts.length ==> (ends[c] === lineEndRule(text, cLike, lineCommentsRule(text, cLike, csharp, 0, 0, true)[c]) && lines[c] === 1 + newlinesBefore(text, cLike, lineCommentsRule(text, cLike, csharp, 0, 0, true)[c])))
        //@ decreases text.length - k
        if (k >= tokenEnd) {
            const t = token(text, k, cLike, csharp, lineStart);
            if (t.lineComment) {
                starts.push(k);
                ends.push(t.end);
                lines.push(line);
            }
            tokenEnd = t.end;
            from = t.from;
            to = t.to;
            comment = t.comment;
            lineStart = t.lineStart;
        }
        const ch = text.slice(k, k + 1);
        const breaks = isLineBreak(ch, cLike);
        const blank = k >= from && k < to && !breaks;
        codeParts.push(blank ? " " : ch);
        plainParts.push(blank && comment ? " " : ch);
        line = line + (breaks ? 1 : 0);
        k = k + 1;
        const full = codeParts.length === 4096;
        codeDone = full ? codeDone + codeParts.join("") : codeDone;
        plainDone = full ? plainDone + plainParts.join("") : plainDone;
        codeParts = full ? [] : codeParts;
        plainParts = full ? [] : plainParts;
    }
    return { code: codeDone + codeParts.join(""), uncommented: plainDone + plainParts.join(""), starts, ends, lines };
}
// pdd_spot: masking a C source keeps its length, comment and code alike.
//@ ensures \result === 11
function spotMaskKeepsLength() {
    const masked = maskText("// a\nint b;", true, false);
    return masked.code.length;
}
// pdd_spot: the uncommented text of a TypeScript source keeps its length too.
//@ ensures \result === 9
function spotUncommentedKeepsLength() {
    const masked = maskText("/* a */ b", false, false);
    return masked.uncommented.length;
}
// pdd_spot: a newline inside a block comment stays a newline in the code.
//@ ensures \result === "\n"
function spotNewlineKept() {
    const masked = maskText("/* a\nb */", false, false);
    return masked.code.slice(4, 5);
}
// pdd_spot: a newline after a line comment stays a newline in the uncommented text.
//@ ensures \result === "\n"
function spotNewlineKeptUncommented() {
    const masked = maskText("// a\nb", false, false);
    return masked.uncommented.slice(4, 5);
}
// pdd_spot: the one line comment of a line is recorded from its slashes to the newline that ends the line.
//@ ensures \result === true
function spotCommentEndsAtLine() {
    const masked = maskText("a // b\nc", false, false);
    return masked.starts.length === 1 && masked.starts[0] === 2 && masked.ends[0] === 6;
}
// pdd_spot: a line comment on the last line runs to the end of the text, and is recorded on its line, the second.
//@ ensures \result === true
function spotCommentOnSecondLine() {
    const masked = maskText("a\nb // c", false, false);
    return masked.starts.length === 1 && masked.starts[0] === 4 && masked.ends[0] === 8 && masked.lines[0] === 2;
}
// pdd_spot: a C# character literal may escape with \x and one hexadecimal digit, so the literal is five characters long.
//@ ensures \result === 5
function spotSingleHexEscape() {
    return charLiteralRule("'\\x4'", 0);
}
// pdd_spot: a character literal may escape with \u and four hexadecimal digits, so the literal is eight characters long.
//@ ensures \result === 8
function spotUnicodeEscape() {
    return charLiteralRule("'\\u0041'", 0);
}
// pdd_spot: a character literal may escape with a backslash and one character, so the literal is four characters long.
//@ ensures \result === 4
function spotSimpleEscape() {
    return charLiteralRule("'\\n'", 0);
}
// pdd_spot: TypeScript ends a line comment at a line separator (U+2028), so the comment is the four characters before it, on line 1.
//@ ensures \result === true
function spotLineSeparatorEndsComment() {
    const masked = maskText("// a\u2028b", false, false);
    return masked.starts.length === 1 && masked.starts[0] === 0 && masked.ends[0] === 4 && masked.lines[0] === 1;
}
// pdd_spot: TypeScript counts a paragraph separator (U+2029) as a line's end, so the comment after one is on line 2.
//@ ensures \result === true
function spotParagraphSeparatorLine() {
    const masked = maskText("a\u2029// b", false, false);
    return masked.starts.length === 1 && masked.starts[0] === 2 && masked.ends[0] === 6 && masked.lines[0] === 2;
}
// pdd_spot: a TypeScript string holds a line separator, so the slashes after it, inside the string, are no comment.
//@ ensures \result === 0
function spotLineSeparatorInString() {
    const masked = maskText("\"a\u2028// b\"", false, false);
    return masked.starts.length;
}
// pdd_spot: C reads a line separator as no line's end, so the line comment runs on past it to the end of the text.
//@ ensures \result === true
function spotLineSeparatorInC() {
    const masked = maskText("// a\u2028b", true, false);
    return masked.starts.length === 1 && masked.ends[0] === 6 && masked.lines[0] === 1;
}
// pdd_spot: a line separator inside a block comment stays in the code, as a newline does, so the code's lines are the text's.
//@ ensures \result === true
function spotLineSeparatorKept() {
    const text = "/* a\u2028b */";
    const masked = maskText(text, false, false);
    return masked.code.slice(4, 5) === text.slice(4, 5) && masked.uncommented.slice(4, 5) === text.slice(4, 5);
}
// pdd_spot: two slashes inside a string are no comment.
//@ ensures \result === 0
function spotSlashesInString() {
    const masked = maskText("a = \"// b\";", false, false);
    return masked.starts.length;
}
// pdd_spot: a TypeScript template runs on past a newline, so two slashes on its second line are no comment.
//@ ensures \result === 0
function spotSlashesInTemplate() {
    const masked = maskText("`a\n// b`", false, false);
    return masked.starts.length;
}
// pdd_spot: a C character literal of a double quote opens no string, so the comment after it is recorded.
//@ ensures \result === true
function spotQuoteInCharLiteral() {
    const masked = maskText("c = '\"'; // x", true, false);
    return masked.starts.length === 1 && masked.starts[0] === 9;
}
// pdd_spot: in C, a # after the spaces that open a line starts a preprocessor line, and two slashes on it are no comment.
//@ ensures \result === 0
function spotIndentedDirective() {
    const masked = maskText("  # a // b", true, false);
    return masked.starts.length;
}
// pdd_spot: in C, a # after code on its line opens nothing, so the line's comment is recorded.
//@ ensures \result === true
function spotHashMidLine() {
    const masked = maskText("a # // b", true, false);
    return masked.starts.length === 1 && masked.starts[0] === 4;
}
// pdd_spot: a C preprocessor line ends at its newline, so a comment on the next line is recorded.
//@ ensures \result === true
function spotDirectiveEndsAtNewline() {
    const masked = maskText("# a // b\n// c", true, false);
    return masked.starts.length === 1 && masked.starts[0] === 9;
}
// pdd_spot: a backslash before its newline continues a C preprocessor line, so two slashes on the next line are no comment.
//@ ensures \result === 0
function spotDirectiveContinued() {
    const masked = maskText("# a \\\n// b", true, false);
    return masked.starts.length;
}
// pdd_spot: in TypeScript a single quote opens a string, and two slashes inside it are no comment.
//@ ensures \result === 0
function spotSingleQuotedString() {
    const masked = maskText("'// b'", false, false);
    return masked.starts.length;
}
// pdd_spot: a C character literal of an escaped quote ends at its closing quote, so the comment after it is recorded.
//@ ensures \result === true
function spotEscapedCharLiteral() {
    const masked = maskText("c = '\\''; // x", true, false);
    return masked.starts.length === 1 && masked.starts[0] === 10;
}
// pdd_spot: in C a quote that closes no character literal opens nothing, so the comment after it is recorded.
//@ ensures \result === true
function spotLoneQuoteInC() {
    const masked = maskText("x' // y", true, false);
    return masked.starts.length === 1 && masked.starts[0] === 3;
}
// pdd_spot: a C# interpolated verbatim string ends at a quote after a backslash, so the comment after it is recorded.
//@ ensures \result === true
function spotInterpolatedVerbatim() {
    const masked = maskText("$@\"a\\\" // b\"", true, true);
    return masked.starts.length === 1 && masked.starts[0] === 7;
}
// pdd_spot: a C# raw string opened by four quotes runs past three to its closing four, so two slashes inside it are no comment.
//@ ensures \result === 0
function spotFourQuoteRaw() {
    const masked = maskText("\"\"\"\" \"\"\" // \"\"\"\"", true, true);
    return masked.starts.length;
}
// pdd_spot: a string not opened on a backtick ends at its line's newline, so a comment on the next line is recorded.
//@ ensures \result === true
function spotStringEndsAtNewline() {
    const masked = maskText("\"a\n// b\"", false, false);
    return masked.starts.length === 1 && masked.starts[0] === 3;
}
// pdd_spot: a block comment is blanked in the uncommented text, newlines aside, and in the code.
//@ ensures \result === true
function spotBlockBlankedInBoth() {
    const masked = maskText("a /* b */ c", false, false);
    return masked.uncommented === "a         c" && masked.code.slice(5, 6) === " ";
}
// pdd_spot: two slashes inside a block comment are no line comment.
//@ ensures \result === 0
function spotSlashesInBlock() {
    const masked = maskText("/* // */ a", true, false);
    return masked.starts.length;
}
// pdd_spot: a block comment ends at its first star and slash, so a line comment after it is recorded.
//@ ensures \result === true
function spotCommentAfterBlock() {
    const masked = maskText("/* a */ // b", false, false);
    return masked.starts.length === 1 && masked.starts[0] === 8;
}
// pdd_spot: in C, a line that opens with # is a preprocessor line, and two slashes on it are no comment.
//@ ensures \result === 0
function spotSlashesInDirective() {
    const masked = maskText("# a // b", true, false);
    return masked.starts.length;
}
// pdd_spot: in TypeScript, # opens nothing, so the same line's comment is recorded.
//@ ensures \result === true
function spotHashInTypeScript() {
    const masked = maskText("# a // b", false, false);
    return masked.starts.length === 1 && masked.starts[0] === 4;
}
// pdd_spot: a C# verbatim string ends at a quote after a backslash, so the comment after it is recorded.
//@ ensures \result === true
function spotVerbatimBackslash() {
    const masked = maskText("s = @\"a\\\" // b\";", true, true);
    return masked.starts.length === 1 && masked.starts[0] === 10;
}
// pdd_spot: in C the same backslash escapes the quote, and the slashes stay inside the string.
//@ ensures \result === 0
function spotEscapedQuoteInC() {
    const masked = maskText("s = @\"a\\\" // b\";", true, false);
    return masked.starts.length;
}
// pdd_spot: two quotes inside a C# verbatim string are one quote, and the string runs on past them.
//@ ensures \result === 0
function spotVerbatimDoubledQuote() {
    const masked = maskText("@\"a\"\"// b\"", true, true);
    return masked.starts.length;
}
// pdd_spot: a C# raw string runs to its closing three quotes, past a lone quote, so two slashes inside it are no comment.
//@ ensures \result === 0
function spotSlashesInRawString() {
    const masked = maskText("\"\"\" \" // \"\"\"", true, true);
    return masked.starts.length;
}
// pdd_spot: C has no raw strings: the lone quote closes a string, and the slashes after it open a comment.
//@ ensures \result === true
function spotNoRawStringInC() {
    const masked = maskText("\"\"\" \" // \"\"\"", true, false);
    return masked.starts.length === 1 && masked.starts[0] === 6;
}
/** The characters JavaScript's `\\s` and `trim` count as white space, as site-rules.ts's spaceChars lists them. */
function whiteChars() {
    return " \t\n\r\u000b\u000c\u00a0\u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200a\u2028\u2029\u202f\u205f\u3000\ufeff";
}
/** Whether `c` is one character JavaScript's `\\s` and `trim` count as white space. */
function isWhite(c) {
    // Note: the rule itself, so the attribute scan's proof can read it.
    //@ ensures \result === isWhite(c)
    //@ ensures \result <==> (c.length === 1 && whiteChars().indexOf(c) >= 0)
    return c.length === 1 && whiteChars().indexOf(c) >= 0;
}
/**
 * A rule: from `k` on, for each line of C# `code` (comments and literals blanked) that ends at a newline or at the end
 * of the code, whether it holds code and every character of code on it lies in an attribute list: a `[...]`, brackets
 * nested, that opens after only spaces and tabs on its line, or after such a list and white space. The scan at `k` is
 * in `state` (0 with only spaces and tabs before it on its line, 1 inside a list `depth` brackets deep, 2 past a list
 * with only white space since, 3 past other code); `sawCode` and `allInside` say whether the line's characters before
 * `k` hold code, and whether all of it lies in lists.
 */
function attributeLinesRule(code, k, state, depth, sawCode, allInside) {
    //@ type k nat
    //@ decreases code.length + 1 - k
    if (k > code.length)
        return [];
    const c = code.slice(k, k + 1);
    if (k === code.length)
        return [sawCode ? allInside : false];
    if (c === "\n")
        return [sawCode ? allInside : false].concat(attributeLinesRule(code, k + 1, state === 1 ? 1 : 0, depth, false, true));
    const white = isWhite(c);
    if (state === 1)
        return attributeLinesRule(code, k + 1, c === "]" && depth - 1 === 0 ? 2 : 1, c === "[" ? depth + 1 : c === "]" ? depth - 1 : depth, sawCode || !white, allInside);
    if (state !== 3 && c === "[")
        return attributeLinesRule(code, k + 1, 1, 1, true, allInside);
    if ((state === 0 && (c === " " || c === "\t")) || (state === 2 && white))
        return attributeLinesRule(code, k + 1, state, depth, sawCode || !white, allInside && white);
    return attributeLinesRule(code, k + 1, 3, depth, sawCode || !white, allInside && white);
}
/**
 * Whether each line of C# `code` (comments and literals blanked) holds code and every character of code on it lies in
 * an attribute list, read in one pass that holds no flag a character.
 */
function attributeLineFlags(code) {
    //@ type k nat
    // A line is an attribute line exactly when it holds code and every character of code on it lies in a list opened after only spaces and tabs on its line, or after such a list and white space
    //@ ensures \result.length === attributeLinesRule(code, 0, 0, 0, false, true).length
    //@ ensures forall(i: nat, i < \result.length ==> \result[i] === attributeLinesRule(code, 0, 0, 0, false, true)[i])
    const only = [];
    let state = 0;
    let depth = 0;
    let sawCode = false;
    let allInside = true;
    let k = 0;
    while (k <= code.length) {
        //@ invariant k <= code.length + 1
        //@ invariant only.length + attributeLinesRule(code, k, state, depth, sawCode, allInside).length === attributeLinesRule(code, 0, 0, 0, false, true).length
        //@ invariant forall(i: nat, i < only.length ==> only[i] === attributeLinesRule(code, 0, 0, 0, false, true)[i])
        //@ invariant forall(i: nat, i < attributeLinesRule(code, k, state, depth, sawCode, allInside).length ==> attributeLinesRule(code, k, state, depth, sawCode, allInside)[i] === attributeLinesRule(code, 0, 0, 0, false, true)[only.length + i])
        //@ decreases code.length + 1 - k
        const c = code.slice(k, k + 1);
        if (k === code.length) {
            only.push(sawCode ? allInside : false);
        }
        else if (c === "\n") {
            only.push(sawCode ? allInside : false);
            if (state !== 1)
                state = 0;
            sawCode = false;
            allInside = true;
        }
        else {
            const white = isWhite(c);
            if (state === 1) {
                sawCode = sawCode || !white;
                if (c === "[")
                    depth = depth + 1;
                else if (c === "]") {
                    depth = depth - 1;
                    if (depth === 0)
                        state = 2;
                }
            }
            else if (state !== 3 && c === "[") {
                sawCode = true;
                state = 1;
                depth = 1;
            }
            else if ((state === 0 && (c === " " || c === "\t")) || (state === 2 && white)) {
                sawCode = sawCode || !white;
                allInside = allInside && white;
            }
            else {
                sawCode = sawCode || !white;
                allInside = allInside && white;
                state = 3;
            }
        }
        k = k + 1;
    }
    return only;
}
// pdd_spot: a character literal of a hexadecimal escape runs past both its digits to its closing quote.
//@ ensures \result === 6
function spotHexEscapeLiteral() {
    return charLiteralRule("'\\x41'", 0);
}
// pdd_spot: a character literal of an octal escape runs past its three digits to its closing quote.
//@ ensures \result === 6
function spotOctalEscapeLiteral() {
    return charLiteralRule("'\\101'", 0);
}
// pdd_spot: an octal escape takes at most three digits, so a fourth before the quote makes no character literal.
//@ ensures \result === 0
function spotFourOctalDigits() {
    return charLiteralRule("'\\1012'", 0);
}
// pdd_spot: a bracket after code on its line opens no attribute list, so the line is no attribute line.
//@ ensures \result === true
function spotBracketAfterCode() {
    const only = attributeLineFlags("x[0]");
    return only.length === 1 && only[0] === false;
}
// pdd_spot: a second attribute list right after the first one, on the line where it closes, is a list too.
//@ ensures \result === true
function spotSecondAttributeList() {
    const only = attributeLineFlags("[A][B]");
    return only.length === 1 && only[0] === true;
}
// pdd_spot: a line of only an attribute list is an attribute line, and the line of code after it isn't.
//@ ensures \result === true
function spotAttributeLine() {
    const only = attributeLineFlags("[A]\nx");
    return only.length === 2 && only[0] === true && only[1] === false;
}
// pdd_spot: a list after another and a space on the line where the first closes is a list too.
//@ ensures \result === true
function spotSpaceBeforeSecondList() {
    const only = attributeLineFlags("[A] [B]");
    return only.length === 1 && only[0] === true;
}
// pdd_spot: a nested list runs on past a newline through its last closing bracket, so both its lines are attribute lines.
//@ ensures \result === true
function spotNestedListSpansNewline() {
    const only = attributeLineFlags("[[\n]]");
    return only.length === 2 && only[0] === true && only[1] === true;
}
// pdd_spot: a line with a list and ordinary code after it is no attribute line.
//@ ensures \result === true
function spotMixedLine() {
    const only = attributeLineFlags("[A] x");
    return only.length === 1 && only[0] === false;
}
// pdd_spot: a first list must follow only spaces and tabs, so one after a no-break space is no list and the line is no attribute line.
//@ ensures \result === true
function spotListAfterNoBreakSpace() {
    const only = attributeLineFlags("\u00a0[A]");
    return only.length === 1 && only[0] === false;
}
// pdd_spot: white space past the last list, a no-break space among it, leaves the line an attribute line.
//@ ensures \result === true
function spotWhiteAfterList() {
    const only = attributeLineFlags("[A]\u00a0 ");
    return only.length === 1 && only[0] === true;
}
return { isHexDigit, isOctalDigit, digitsRule, findRule, isLineBreak, lineEndRule, directiveEndRule, quoteRunRule, quotesFromRule, verbatimEndRule, closeQuoteRule, newlinesBefore, charLiteralRule, opensVerbatim, tokenKindRule, spanRule, lineCommentsRule, uncommentedRule, findFrom, lineEnd, directiveEnd, quoteRun, findQuotes, verbatimEnd, quoteEnd, token, maskText, spotMaskKeepsLength, spotUncommentedKeepsLength, spotNewlineKept, spotNewlineKeptUncommented, spotCommentEndsAtLine, spotCommentOnSecondLine, spotSingleHexEscape, spotUnicodeEscape, spotSimpleEscape, spotLineSeparatorEndsComment, spotParagraphSeparatorLine, spotLineSeparatorInString, spotLineSeparatorInC, spotLineSeparatorKept, spotSlashesInString, spotSlashesInTemplate, spotQuoteInCharLiteral, spotIndentedDirective, spotHashMidLine, spotDirectiveEndsAtNewline, spotDirectiveContinued, spotSingleQuotedString, spotEscapedCharLiteral, spotLoneQuoteInC, spotInterpolatedVerbatim, spotFourQuoteRaw, spotStringEndsAtNewline, spotBlockBlankedInBoth, spotSlashesInBlock, spotCommentAfterBlock, spotSlashesInDirective, spotHashInTypeScript, spotVerbatimBackslash, spotEscapedQuoteInC, spotVerbatimDoubledQuote, spotSlashesInRawString, spotNoRawStringInC, whiteChars, isWhite, attributeLinesRule, attributeLineFlags, spotHexEscapeLiteral, spotOctalEscapeLiteral, spotFourOctalDigits, spotBracketAfterCode, spotSecondAttributeList, spotAttributeLine, spotSpaceBeforeSecondList, spotNestedListSpansNewline, spotMixedLine, spotListAfterNoBreakSpace, spotWhiteAfterList };
})();

// backends/trust-kit/site-rules.ts
const module_backends_trust_kit_site_rules = (() => {
/**
 * The decisions the trust gates' site matching makes within one group of sites, as functions of plain values: which
 * lines form the block of comments above a site, which of a site's anchors it sits at, how the sites sharing one block
 * are ordered and stand, which comment counts as a TRUSTED one, and where a quoted literal ends. `sites.ts` reads the
 * source text, groups the sites, attaches the comments and writes the gate's last line, and passes in what it found.
 */
/** The characters JavaScript's `\s` and `trim` count as white space, each one UTF-16 code unit. */
function spaceChars() {
    return " \t\n\r\u000b\u000c\u00a0\u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200a\u2028\u2029\u202f\u205f\u3000\ufeff";
}
/** Whether `c` is one character JavaScript's `\s` and `trim` count as white space. */
function isSpace(c) {
    // Note: the rule itself, so a proof that imports this file can apply it to a given character.
    //@ ensures \result <==> (c.length === 1 && spaceChars().indexOf(c) >= 0)
    return c.length === 1 && spaceChars().indexOf(c) >= 0;
}
/** The first index of `text` at or after `from` that holds no white space, or its length when there is none. */
function skipSpaces(text, from) {
    //@ requires from >= 0 && from <= text.length
    //@ type i nat
    // Note: the rule itself, so a proof that imports this file can apply it to a given text.
    //@ ensures \result >= from && \result <= text.length
    //@ ensures forall(k: nat, k >= from && k < \result ==> isSpace(text.slice(k, k + 1)))
    //@ ensures \result === text.length || !isSpace(text.slice(\result, \result + 1))
    let found = text.length;
    let i = 0;
    while (i < text.length) {
        //@ invariant i <= text.length
        //@ invariant found === text.length || (found >= from && found < i && !isSpace(text.slice(found, found + 1)))
        //@ invariant forall(k: nat, k >= from && k < i && k < found ==> isSpace(text.slice(k, k + 1)))
        //@ decreases text.length - i
        if (found === text.length && i >= from && !isSpace(text.slice(i, i + 1)))
            found = i;
        i = i + 1;
    }
    return found;
}
/** Whether a line holds a comment and no code: its code, with comments and literal contents blanked, is all white space, and the line itself isn't. */
function commentOnlyLine(code, line) {
    // A line is comment-only exactly when its code is all white space and the line itself is not
    //@ ensures \result <==> (forall(k: nat, k < code.length ==> isSpace(code.slice(k, k + 1))) && exists(k: nat, k < line.length && !isSpace(line.slice(k, k + 1))))
    return skipSpaces(code, 0) === code.length && skipSpaces(line, 0) < line.length;
}
/**
 * Whether the text of a line comment is a TRUSTED one, as the gates read it once its ends are trimmed: `//`, optional
 * white space, `TRUSTED:`, optional white space, then a reason, at least one character that isn't white space.
 */
function isTrustedText(text) {
    // A comment counts as TRUSTED exactly when, past any white space, it reads two slashes, optional white space, TRUSTED and a colon, optional white space and then a reason
    //@ ensures \result <==> exists(s: nat, exists(w: nat, w >= s + 2 && forall(k: nat, k < s ==> isSpace(text.slice(k, k + 1))) && text.slice(s, s + 2) === "//" && forall(k: nat, k >= s + 2 && k < w ==> isSpace(text.slice(k, k + 1))) && text.slice(w, w + 8) === "TRUSTED:" && exists(r: nat, r >= w + 8 && r < text.length && !isSpace(text.slice(r, r + 1)))))
    const start = skipSpaces(text, 0);
    if (text.slice(start, start + 2) !== "//")
        return false;
    const word = skipSpaces(text, start + 2);
    if (text.slice(word, word + 8) !== "TRUSTED:")
        return false;
    return skipSpaces(text, word + 8) < text.length;
}
/**
 * The first line of the block of comments directly above `line`: the run of lines just above it that are
 * comment-only or attribute lines (`inBlock[k]` says so of line k + 1), or `line` itself when the line above isn't one.
 */
function blockStart(inBlock, line) {
    //@ type line nat
    //@ type top nat
    //@ requires line >= 1
    //@ requires line <= inBlock.length + 1
    // The block above a line is the run of comment-only and attribute lines directly above it, ending at the first line that is neither or at the file's start
    //@ ensures \result >= 1 && \result <= line
    //@ ensures forall(k: number, k >= \result && k < line ==> inBlock[k - 1])
    //@ ensures \result === 1 || !inBlock[\result - 2]
    let top = line;
    while (top > 1 && inBlock[top - 2] === true) {
        //@ invariant top >= 1 && top <= line
        //@ invariant forall(k: number, k >= top && k < line ==> inBlock[k - 1])
        //@ decreases top
        top = top - 1;
    }
    return top;
}
/**
 * Which of a site's anchors, in order of preference, it sits at: the first whose block holds a TRUSTED comment
 * (`trusted[k]` is how many the block of anchor k holds), else the first.
 */
function anchorIndex(trusted) {
    //@ requires trusted.length >= 1
    //@ type k nat
    // A site sits at the first of its anchors whose block holds a TRUSTED comment, and at its first anchor when none does
    //@ ensures \result >= 0 && \result < trusted.length
    //@ ensures forall(j: nat, j < \result ==> trusted[j] <= 0)
    //@ ensures trusted[\result] > 0 || (\result === 0 && forall(j: nat, j < trusted.length ==> trusted[j] <= 0))
    let k = 0;
    while (k < trusted.length && trusted[k] <= 0) {
        //@ invariant k <= trusted.length
        //@ invariant forall(j: nat, j < k ==> trusted[j] <= 0)
        //@ decreases trusted.length - k
        k = k + 1;
    }
    return k < trusted.length ? k : 0;
}
/** How two sites that share one block order: required before optional, then by line. Negative puts `a` first. */
function siteOrder(aOptional, aLine, bOptional, bLine) {
    // The gate takes a group's required sites before its optional ones, and sites of one kind by their line
    //@ ensures (!aOptional && bOptional) ==> \result === 0 - 1
    //@ ensures (aOptional && !bOptional) ==> \result === 1
    //@ ensures aOptional === bOptional ==> \result === aLine - bLine
    if (aOptional !== bOptional)
        return aOptional ? 1 : 0 - 1;
    return aLine - bLine;
}
/**
 * The standing of the site in place `index` (from 0, in the group's order) of a group whose block holds `comments`
 * TRUSTED comments: "justified" by the comment in the same place, else "MISSING" for a required site, else "unclaimed".
 */
function siteStanding(index, optional, comments) {
    //@ requires index >= 0
    // The site in place k of a group is justified exactly when the group's block holds more than k TRUSTED comments, and a required site that isn't is MISSING
    //@ ensures \result === "justified" <==> index < comments
    //@ ensures \result === "MISSING" <==> (index >= comments && !optional)
    //@ ensures \result === "justified" || \result === "MISSING" || \result === "unclaimed"
    if (index < comments)
        return "justified";
    return optional ? "unclaimed" : "MISSING";
}
/** How many of the `comments` TRUSTED comments in the block of a group of `sites` sites sit past one for each site. */
function strayComments(sites, comments) {
    // Every TRUSTED comment in a group's block past one for each of its sites is a STRAY problem, so within a group one comment never covers two of its sites
    //@ ensures comments <= sites ==> \result === 0
    //@ ensures comments > sites ==> \result === comments - sites
    return comments > sites ? comments - sites : 0;
}
/** Whether a comment in a source is a STRAY: a TRUSTED comment in a source the run owns that no site claimed. */
function strayInSource(owned, trusted, claimed) {
    // A TRUSTED comment in a source the run owns is a STRAY problem exactly when no site claimed it
    //@ ensures \result <==> (owned && trusted && !claimed)
    return owned && trusted && !claimed;
}
/**
 * Where a quoted literal that opens at `at` on `quote` ends: past its closing quote, a backslash escaping the next
 * character; a literal on a quote other than a backtick also ends at the end of its line, and any literal at the end
 * of the text. A quote or newline is escaped exactly when an odd number of backslashes run directly before it, after
 * the opening quote. `quote` is one of the three quotes the masking opens a literal on: `"`, `'` or a backtick, each one
 * UTF-16 code unit, so JavaScript and the proof read it alike. Positions count the host string's units: UTF-16 code
 * units in JavaScript and characters in the proof, which number alike only on text with no astral character.
 */
function quotedEnd(text, at, quote) {
    //@ type at nat
    //@ requires quote === "\"" || quote === "'" || quote === "`"
    //@ type end nat
    //@ ensures \result <= text.length
    // A quoted literal ends just past the first quote, or newline unless it opened on a backtick, that no odd run of backslashes escapes, or else at the end of the text
    //@ ensures \result === text.length || ((text.slice(\result - 1, \result) === quote || (quote !== "`" && text.slice(\result - 1, \result) === "\n")) && exists(j: nat, j > at && j <= \result - 1 && forall(m: nat, m >= j && m + 1 < \result ==> text.slice(m, m + 1) === "\\") && (j === at + 1 || text.slice(j - 1, j) !== "\\") && (\result - 1 - j) % 2 === 0))
    //@ ensures forall(k: nat, k > at && k + 1 < \result && (text.slice(k, k + 1) === quote || (quote !== "`" && text.slice(k, k + 1) === "\n")) ==> forall(j: nat, j > at && j <= k && forall(m: nat, m >= j && m < k ==> text.slice(m, m + 1) === "\\") && (j === at + 1 || text.slice(j - 1, j) !== "\\") ==> (k - j) % 2 === 1))
    let end = at + 1;
    while (end < text.length && text.slice(end, end + 1) !== quote && !(quote !== "`" && text.slice(end, end + 1) === "\n")) {
        //@ invariant exists(j: nat, j > at && j <= end && forall(m: nat, m >= j && m < end ==> text.slice(m, m + 1) === "\\") && (j === at + 1 || text.slice(j - 1, j) !== "\\") && (end - j) % 2 === 0)
        //@ invariant forall(k: nat, k > at && k < end && (text.slice(k, k + 1) === quote || (quote !== "`" && text.slice(k, k + 1) === "\n")) ==> forall(j: nat, j > at && j <= k && forall(m: nat, m >= j && m < k ==> text.slice(m, m + 1) === "\\") && (j === at + 1 || text.slice(j - 1, j) !== "\\") ==> (k - j) % 2 === 1))
        //@ decreases text.length - end
        end = end + (text.slice(end, end + 1) === "\\" ? 2 : 1);
    }
    return end + 1 < text.length ? end + 1 : text.length;
}
// pdd_spot: a TRUSTED comment with a reason counts.
//@ ensures \result === true
function spotTrustedReason() {
    return isTrustedText("// TRUSTED: the binding is F*'s own");
}
// pdd_spot: the white space around the slashes and the word is optional, and the comment's ends are trimmed.
//@ ensures \result === true
function spotTrustedSpacing() {
    return isTrustedText("  //TRUSTED:x  ");
}
// pdd_spot: tabs count as white space around the slashes and the word.
//@ ensures \result === true
function spotTrustedTabs() {
    return isTrustedText("//\t TRUSTED:\t the reason");
}
// pdd_spot: TRUSTED with no reason after the colon, only white space, doesn't count.
//@ ensures \result === false
function spotTrustedNoReason() {
    return isTrustedText("// TRUSTED:   ");
}
// pdd_spot: a lowercase trusted doesn't count.
//@ ensures \result === false
function spotTrustedLowercase() {
    return isTrustedText("// trusted: a reason");
}
// pdd_spot: a block comment doesn't count.
//@ ensures \result === false
function spotTrustedBlockComment() {
    return isTrustedText("/* TRUSTED: a reason */");
}
// pdd_spot: TRUSTED without its colon doesn't count.
//@ ensures \result === false
function spotTrustedNoColon() {
    return isTrustedText("// TRUSTED reason");
}
// pdd_spot: a TRUSTED word that isn't the comment's first doesn't count.
//@ ensures \result === false
function spotTrustedNotFirst() {
    return isTrustedText("// see TRUSTED: a reason");
}
// pdd_spot: a line whose code is blank and which holds a comment is comment-only.
//@ ensures \result === true
function spotCommentOnlyLine() {
    return commentOnlyLine("   ", "   // TRUSTED: a reason");
}
// pdd_spot: a blank line is not comment-only.
//@ ensures \result === false
function spotBlankLine() {
    return commentOnlyLine("  ", "  ");
}
// pdd_spot: a line with code is not comment-only, even with a comment after the code.
//@ ensures \result === false
function spotCodeLine() {
    return commentOnlyLine("int x;", "int x; // a comment");
}
// pdd_spot: comments on lines 2 and 3 above line 4, under code on line 1, make a block from line 2.
//@ ensures \result === 2
function spotBlockOverComments() {
    return blockStart([false, true, true], 4);
}
// pdd_spot: comments from the file's first line make a block from line 1.
//@ ensures \result === 1
function spotBlockFromFileStart() {
    return blockStart([true, true], 3);
}
// pdd_spot: a blank line or code right above a line leaves it no block: the line is its own top.
//@ ensures \result === 3
function spotNoBlock() {
    return blockStart([true, false], 3);
}
// pdd_spot: a site on the file's first line has no block above it: the line is its own top.
//@ ensures \result === 1
function spotFirstLine() {
    return blockStart([], 1);
}
// pdd_spot: a string literal ends just past its closing quote, before the code that follows it.
//@ ensures \result === 4
function spotLiteralEnds() {
    return quotedEnd("\"ab\" + x", 0, "\"");
}
// pdd_spot: a string literal with no closing quote runs to the end of the text.
//@ ensures \result === 4
function spotUnclosedLiteral() {
    return quotedEnd("\"abc", 0, "\"");
}
// pdd_spot: a quote after a backslash is escaped: the literal ends at the next quote.
//@ ensures \result === 4
function spotEscapedQuote() {
    return quotedEnd("\"\\\"\"", 0, "\"");
}
// pdd_spot: two backslashes escape each other, so the quote after them closes the literal.
//@ ensures \result === 4
function spotEvenBackslashes() {
    return quotedEnd("\"\\\\\"x", 0, "\"");
}
// pdd_spot: an empty literal ends at its second quote, before a quote that follows it.
//@ ensures \result === 2
function spotAdjacentQuotes() {
    return quotedEnd("\"\"\"", 0, "\"");
}
// pdd_spot: a literal on a double quote ends at the end of its line.
//@ ensures \result === 3
function spotLineEnds() {
    return quotedEnd("\"a\nb\"", 0, "\"");
}
// pdd_spot: a literal on a backtick runs on past the end of its line.
//@ ensures \result === 3
function spotBacktickSpansLines() {
    return quotedEnd("`\n`x", 0, "`");
}
// pdd_spot: a literal opening on the text's last character ends at the end of the text.
//@ ensures \result === 1
function spotLiteralAtEnd() {
    return quotedEnd("\"", 0, "\"");
}
// pdd_spot: a literal opening at the text's end ends there.
//@ ensures \result === 0
function spotLiteralPastEnd() {
    return quotedEnd("", 0, "\"");
}
// pdd_spot: a literal on a single quote ends just past its closing single quote.
//@ ensures \result === 3
function spotSingleQuoteLiteral() {
    return quotedEnd("'a' x", 0, "'");
}
// pdd_spot: a literal opening past the text's start ends just past its own closing quote, whatever comes before it.
//@ ensures \result === 5
function spotLiteralAfterStart() {
    return quotedEnd("x\\\"a\"y", 2, "\"");
}
return { spaceChars, isSpace, skipSpaces, commentOnlyLine, isTrustedText, blockStart, anchorIndex, siteOrder, siteStanding, strayComments, strayInSource, quotedEnd, spotTrustedReason, spotTrustedSpacing, spotTrustedTabs, spotTrustedNoReason, spotTrustedLowercase, spotTrustedBlockComment, spotTrustedNoColon, spotTrustedNotFirst, spotCommentOnlyLine, spotBlankLine, spotCodeLine, spotBlockOverComments, spotBlockFromFileStart, spotNoBlock, spotFirstLine, spotLiteralEnds, spotUnclosedLiteral, spotEscapedQuote, spotEvenBackslashes, spotAdjacentQuotes, spotLineEnds, spotBacktickSpansLines, spotLiteralAtEnd, spotLiteralPastEnd, spotSingleQuoteLiteral, spotLiteralAfterStart };
})();

// backends/trust-kit/sites.ts
const module_backends_trust_kit_sites = (() => {
/**
 * The trust account of a TypeScript, C or C# source, as the LemmaScript, pulse-c and pulse-csharp gates check it: each
 * assumption the tool's own output shows (a site) carries its own `// TRUSTED: <why>` comment in the comments directly
 * above it (and, in C#, the attribute lines among them), and every TRUSTED comment sits on one. Where several sites
 * share one block of comments, as two attributes of one member do, the block holds one TRUSTED comment for each.
 * Nothing here parses a language: it reads which characters are comments, literals and code, enough to find comment
 * blocks and to keep a comment or a string from faking or hiding one. A C source is read as every C dialect gcc and
 * clang lex alike (c-comments.ts). It imports only Node's own modules and pdd-kit modules that do, since the committed
 * trust gate carries it.
 */
const { shownPath } = module_workflows_lib_repository_paths;
const { maskC } = module_backends_trust_kit_c_comments;
const { attributeLineFlags, maskText } = module_backends_trust_kit_trust_mask_rules;
const { anchorIndex, blockStart, commentOnlyLine, isTrustedText, siteOrder, siteStanding, strayComments, strayInSource } = module_backends_trust_kit_site_rules;
/** The text of `source` as it is written: each line with the line end it is written with, byte for byte. */
const writtenText = (source) => source.lines.map((line, index) => line + source.ends[index]).join("");
/** `text` with comments and literal contents blanked to spaces (newlines kept), the same with only the comments blanked, and its line comments. */
function maskSource(text, language) {
    if (language === "c")
        return maskC(text);
    const masked = maskText(text, language !== "typescript", language === "csharp");
    const comments = masked.starts.map((start, index) => ({ line: masked.lines[index], text: text.slice(start, masked.ends[index]) }));
    return { code: masked.code, uncommented: masked.uncommented, comments };
}
/** The 1-based lines of C# `code` on which every character of code belongs to an attribute list, `[...]` opening a line. */
function attributeOnlyLines(code) {
    const only = attributeLineFlags(code);
    return new Set(only.flatMap((flag, index) => flag ? [index + 1] : []));
}
function readSourceText(path, text, language) {
    // C, C# and TypeScript all end a line at \r\n and at a lone \r, as at \n, so the lines are the ones the tools count.
    // C# also ends one at U+0085, U+2028 and U+2029, inside a string or a comment alike, so they become line feeds too.
    // TypeScript ends a line and a line comment at U+2028 and U+2029 but keeps them in a string, so the masking reads
    // them, keeps them in both masked texts, and the lines split at them.
    const normalize = (written) => written.replace(language === "csharp" ? /\r\n?|[\u0085\u2028\u2029]/g : /\r\n?/g, "\n");
    const normalized = normalize(text);
    const lineBreak = language === "typescript" ? /[\n\u2028\u2029]/ : "\n";
    // C is masked as written, since clang reads \n\r after a backslash as one newline; the masks keep every \r and \n
    // where the text has it, so they split into the same lines.
    const masked = language === "c" ? maskSource(text, language) : maskSource(normalized, language);
    const code = language === "c" ? normalize(masked.code) : masked.code;
    const uncommented = language === "c" ? normalize(masked.uncommented) : masked.uncommented;
    const comments = language === "c" ? masked.comments.map(comment => ({ line: comment.line, text: normalize(comment.text) })) : masked.comments;
    // The lines as written, each with its own line end kept beside it, so a copy of the file is the file byte for byte.
    const parts = text.split(language === "typescript" ? /(\r\n|\r|\n|\u2028|\u2029)/ : language === "csharp" ? /(\r\n|\r|\n|\u0085|\u2028|\u2029)/ : /(\r\n|\r|\n)/);
    const lines = parts.filter((_, index) => index % 2 === 0);
    const ends = [...parts.filter((_, index) => index % 2 === 1), ""];
    const codeLines = code.split(lineBreak);
    const attributeOnly = language === "csharp" ? attributeOnlyLines(code) : new Set();
    const inBlock = lines.map((line, index) => commentOnlyLine(codeLines[index] ?? "", line) || attributeOnly.has(index + 1));
    return { path, language, lines, ends, code: codeLines, uncommented: uncommented.split(lineBreak), comments, attributeOnly, inBlock };
}
const isTrusted = (comment) => isTrustedText(comment.text);
/** The first line of the comments (and, in C#, attribute lines) directly above `line`; a blank line or code ends them. `line` itself when there are none. */
function blockTop(source, line) {
    if (line <= 1 || line > source.inBlock.length + 1)
        return line;
    return blockStart(source.inBlock, line);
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
        const line = site.anchors[anchorIndex(site.anchors.map(anchor => trustedBetween(source, blockTop(source, anchor), anchor).length))];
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
        group.sites.sort((a, b) => siteOrder(a.optional, a.line, b.optional, b.line));
        const required = group.sites.filter(site => !site.optional).length;
        for (const comment of comments.slice(0, group.sites.length))
            claimed.add(comment);
        for (const [index, site] of group.sites.entries()) {
            const standing = siteStanding(index, site.optional, comments.length);
            if (standing === "justified")
                lines.push(`justified  ${site.label}  ${where(group.source, site.line, root)}  ${comments[index].text.trim()}`);
            else if (standing === "MISSING") {
                problems++;
                lines.push(`MISSING    ${site.label}  ${where(group.source, site.line, root)}  (${comments.length ? `${required} assumptions share the comments above it and only ${comments.length} TRUSTED comment(s) sit there: each needs its own` : "no \"// TRUSTED: <why>\" in the comments directly above it"})`);
            }
        }
        for (const extra of comments.slice(comments.length - strayComments(group.sites.length, comments.length))) {
            problems++;
            claimed.add(extra);
            lines.push(`STRAY      ${where(group.source, extra.line, root)}  "${extra.text.trim()}" is one TRUSTED comment more than the ${group.sites.length} assumption(s) it sits above`);
        }
    }
    for (const source of sources) {
        const mine = owned(source.path);
        if (!mine)
            continue;
        for (const comment of source.comments) {
            if (!strayInSource(mine, isTrusted(comment), claimed.has(comment)))
                continue;
            problems++;
            lines.push(`STRAY      ${where(source, comment.line, root)}  "${comment.text.trim()}" sits on nothing the tool takes on trust`);
        }
    }
    return { lines, problems };
}
return { writtenText, maskSource, readSourceText, isTrusted, blockTop, trustedBetween, matchTrusted };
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
 * The sh line that defines `system_program` and `system_run`, for a script that runs the system's own programs, never
 * one PATH names. `system_program NAME` prints the file NAME in the system's default PATH by its absolute path, and
 * fails when no folder there holds one. The folders are the ones `getconf PATH` prints, with getconf run as
 * /usr/bin/getconf or /bin/getconf, or else /usr/bin and /bin; an entry that isn't absolute is skipped. `system_run NAME
 * ARGS…` runs that file with ARGS, or says there is none and returns 127. Neither reads the caller's PATH or the folder
 * the script runs in, and the file runs by its path, so no function, alias, builtin or remembered path of that name
 * stands in for it. They use only what Bash 3.2, Bash 5, dash and zsh read alike: `[`, `printf`, `case` and `${x%%:*}`.
 * They replace `command -p`. Bash 3.2, which is macOS's /bin/sh, answers `command -p -v` before it switches to the
 * default PATH (bash-3.2/builtins/command.def), so it names the caller's PATH's file. When it runs a program under
 * `command -p`, it keeps the paths it remembered from the caller's PATH.
 */
const systemProgramLine = `system_program() { (pdd_dirs=; for pdd_getconf in /usr/bin/getconf /bin/getconf; do if [ -x "$pdd_getconf" ]; then pdd_dirs="$("$pdd_getconf" PATH 2>/dev/null)" || pdd_dirs=; break; fi; done; [ -n "$pdd_dirs" ] || pdd_dirs=/usr/bin:/bin; pdd_rest="$pdd_dirs:"; while [ -n "$pdd_rest" ]; do pdd_dir="\${pdd_rest%%:*}"; pdd_rest="\${pdd_rest#*:}"; case "$pdd_dir" in /*) if [ -f "$pdd_dir/$1" ] && [ -x "$pdd_dir/$1" ]; then printf '%s\\n' "$pdd_dir/$1"; exit 0; fi ;; esac; done; exit 1); }; system_run() { pdd_program="$(system_program "$1")" || { printf '%s\\n' "there is no $1 in the system's folders, so it didn't run" >&2; return 127; }; shift; "$pdd_program" "$@"; }`;
/**
 * The sh line that sets `$system` to what `uname -s` and `uname -m` print, joined by a dash, with `-musl` after it on a
 * Linux whose C library is musl. musl's `ldd --version` prints its name on stderr and exits 1, so its words are read,
 * never its exit status; glibc's names GNU libc or GLIBC. With no ldd that says either, the dynamic loaders decide: a
 * musl one alone (`/lib/ld-musl-*.so.1`) is musl, glibc's alone (`ld-linux*.so.*` in /lib or /lib64) glibc, and both or
 * neither `-unknown-libc`, which no build is for, so an install stops rather than guess. `run` comes before each
 * program's name: `system_run `, the system's own, for {@link systemLine}, or nothing, for a script that runs every
 * program from PATH.
 */
const systemLineOf = (run) => `system="$(${run}uname -s)-$(${run}uname -m)"; case "$system" in Linux-*) case "$(${run}ldd --version 2>&1 || :)" in *musl*) system="$system-musl" ;; *GLIBC* | *"GNU libc"*) ;; *) libc=; for loader in /lib/ld-musl-*.so.1 /lib/ld-linux*.so.* /lib64/ld-linux*.so.*; do [ -e "$loader" ] || continue; case "$loader" in */ld-musl-*) libc="$libc musl" ;; *) libc="$libc glibc" ;; esac; done; case "$libc" in " musl") system="$system-musl" ;; *musl* | "") system="$system-unknown-libc" ;; esac ;; esac ;; esac`;
/** {@link systemLineOf} with the system's own uname and ldd ({@link systemProgramLine}'s `system_run`), never one PATH names. */
const systemLine = systemLineOf("system_run ");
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
return { hostPlatform, systemProgramLine, systemLineOf, systemLine, systemPatterns, platformsText, buildGuardLine, patternsOf, buildHere };
})();

// backends/unzip-rules.ts
const module_backends_unzip_rules = (() => {
/**
 * The sh lines that find what unpacks a zip on this machine, for `unzipLine`: the system's own unzip where there is
 * one; else, under Git for Windows or MSYS2 (`MINGW*`, `MSYS*`), Windows' own tar.exe, a bsdtar that reads zips from
 * Windows 10 1803 on, named by its full path in System32 (`cygpath -u -S`) as curl.exe is. Git for Windows ships no
 * unzip since 2.56.1(2). They read `$system`, `uname -s` and `uname -m` joined by a dash, and the sh functions
 * `system_program` and `system_run` that system.ts's lines define, and set `unzip_program`, the system's unzip by its
 * absolute path or nothing, and `unzip_tar`. lean-kit's elan and Lean installs and the Verus install unpack their zips
 * this way.
 */
function findUnzipLines() {
    // The unzip finder is two sh lines that take the system's unzip from system_program, and look for Windows' tar.exe in System32 only under Git for Windows or MSYS2 when there is none
    //@ ensures \result.length === 2
    //@ ensures \result[0] === "unzip_program=\"$(system_program unzip)\" || unzip_program="
    //@ ensures \result[1] === "unzip_tar=; if [ -z \"$unzip_program\" ]; then case \"$system\" in MINGW* | MSYS*) unzip_tar=\"$(system_run cygpath -u -S)/tar.exe\"; [ -x \"$unzip_tar\" ] || unzip_tar= ;; esac; fi"
    return [
        `unzip_program="$(system_program unzip)" || unzip_program=`,
        `unzip_tar=; if [ -z "$unzip_program" ]; then case "$system" in MINGW* | MSYS*) unzip_tar="$(system_run cygpath -u -S)/tar.exe"; [ -x "$unzip_tar" ] || unzip_tar= ;; esac; fi`,
    ];
}
/**
 * The one sh command, after `findUnzipLines`, that unpacks the zip `zip` into the folder `into`, which it makes. Each
 * is a shell word the caller has already quoted, such as `"$work/verus.zip"`: the line holds each as it is spelled, and
 * quotes nothing itself. It runs the system's unzip by the path `findUnzipLines` found, or Windows' tar.exe by its full
 * path, on the paths cygpath converts. With neither it stops before unpacking anything: under Git for Windows saying
 * where each comes from, elsewhere to install unzip. That no entry lands outside `into` is the extractors' doing, not
 * this text's: unzip drops a path's `..` and bsdtar refuses an entry with one, which the Verus install's tests check on
 * real zips.
 */
function unzipLine(zip, into) {
    // The unzip line is the sh text that runs the unzip the finder found by its path, else Windows' tar.exe by its full path, else exits 1 saying why, with the caller's quoted words as spelled
    //@ ensures \result === "if [ -n \"$unzip_program\" ]; then \"$unzip_program\" -oq " + zip + " -d " + into + "; elif [ -n \"$unzip_tar\" ]; then system_run mkdir -p " + into + "; \"$unzip_tar\" -xf \"$(system_run cygpath -w " + zip + ")\" -C \"$(system_run cygpath -w " + into + ")\"; else case \"$system\" in MINGW* | MSYS*) echo \"there is no unzip in the system's folders, so nothing was installed: on Windows, Git for Windows 2.56.1(2) and later ship no unzip, and Windows 10 1803 and later have their own tar.exe in System32, which unpacks a zip\" ;; *) echo \"there is no unzip in the system's folders, so nothing was installed: install unzip with the system's package manager\" ;; esac >&2; exit 1; fi"
    return `if [ -n "$unzip_program" ]; then "$unzip_program" -oq ${zip} -d ${into}; elif [ -n "$unzip_tar" ]; then system_run mkdir -p ${into}; "$unzip_tar" -xf "$(system_run cygpath -w ${zip})" -C "$(system_run cygpath -w ${into})"; else case "$system" in MINGW* | MSYS*) echo "there is no unzip in the system's folders, so nothing was installed: on Windows, Git for Windows 2.56.1(2) and later ship no unzip, and Windows 10 1803 and later have their own tar.exe in System32, which unpacks a zip" ;; *) echo "there is no unzip in the system's folders, so nothing was installed: install unzip with the system's package manager" ;; esac >&2; exit 1; fi`;
}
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

// backends/lean-kit/toolchain-rules.ts
const module_backends_lean_kit_toolchain_rules = (() => {
/**
 * The rules pdd-kit's Lean and Lake processes are started by, as functions of plain values: which variables of the
 * environment such a process never inherits, the ones it gets from the pinned toolchain instead, and how a toolchain's
 * name splits into the repository and tag elan reads. The callers read the environment, write each name in upper case
 * with Node's `toUpperCase`, and check that each part of a toolchain's name is one safe folder name.
 */
/**
 * The variables Lake reads, at the pinned Lean, to pick a toolchain or a program it runs, besides PATH, ELAN_HOME and
 * ELAN_TOOLCHAIN: `findInstall?`, `findLeanInstall?`, `findLakeInstall?` and `findElanInstall?`, and `LeanInstall.get`'s
 * `findAr` and `setCc`, in Lake's Config/InstallPath.lean, and `getCurl` in Util/Url.lean.
 */
//@ pure
function leanOverrides() {
    return ["LAKE_OVERRIDE_LEAN", "LEAN", "LEAN_SYSROOT", "LAKE_HOME", "ELAN", "LEAN_CC", "LEAN_AR", "CURL"];
}
/** Whether a Lean or Lake process gets the pinned toolchain's own value for a variable named `upper` in upper case. */
//@ pure
function replacedName(upper) {
    // A Lean process keeps every variable of pdd-kit's environment but each spelling, in any case, of PATH, ELAN_HOME, ELAN_TOOLCHAIN and the variables Lake reads to pick a toolchain or program
    //@ ensures \result <==> (upper === "PATH" || upper === "ELAN_HOME" || upper === "ELAN_TOOLCHAIN" || (upper in leanOverrides()))
    return upper === "PATH" || upper === "ELAN_HOME" || upper === "ELAN_TOOLCHAIN" || leanOverrides().includes(upper);
}
/** Which variables of an environment a Lean or Lake process keeps, given each one's name in upper case, in order. */
function keptVariables(uppers) {
    // A Lean process keeps every variable of pdd-kit's environment but each spelling, in any case, of PATH, ELAN_HOME, ELAN_TOOLCHAIN and the variables Lake reads to pick a toolchain or program
    //@ ensures \result.length === uppers.length
    //@ ensures forall(k: nat, k < uppers.length ==> (\result[k] <==> !replacedName(uppers[k])))
    //@ type at nat
    const kept = [];
    let at = 0;
    while (at < uppers.length) {
        //@ invariant at <= uppers.length
        //@ invariant kept.length === at
        //@ invariant forall(k: nat, k < at ==> (kept[k] <==> !replacedName(uppers[k])))
        //@ decreases uppers.length - at
        kept.push(!replacedName(uppers[at]));
        at = at + 1;
    }
    return kept;
}
/**
 * The index of the first variable named PATH in any case, given each one's name in upper case, in order, or the number
 * of variables when none is: the PATH whose value a Lean or Lake process's PATH keeps after the toolchain's `bin`.
 */
function pathIndex(uppers) {
    // The PATH rule picks the first variable named PATH in any case, the one whose value a Lean process keeps after the toolchain's bin, and none when the environment has none
    //@ ensures 0 <= \result && \result <= uppers.length
    //@ ensures \result < uppers.length ==> uppers[\result] === "PATH"
    //@ ensures forall(k: nat, k < \result ==> uppers[k] !== "PATH")
    //@ type at nat
    let at = 0;
    while (at < uppers.length) {
        //@ invariant at <= uppers.length
        //@ invariant forall(k: nat, k < at ==> uppers[k] !== "PATH")
        //@ decreases uppers.length - at
        //@ done_with at < uppers.length ==> uppers[at] === "PATH"
        if (uppers[at] === "PATH")
            break;
        at = at + 1;
    }
    return at;
}
/**
 * The variables a Lean or Lake process gets from the pinned toolchain: `pathName`, the spelling of PATH the environment
 * has (PATH when it has none), with the toolchain's `bin` first and the environment's `path` after it, joined by `;` on
 * Windows and `:` elsewhere; ELAN_HOME the elan home checked; ELAN_TOOLCHAIN naming the toolchain; LAKE_OVERRIDE_LEAN
 * false, so Lake uses the Lean beside it; LEAN and LEAN_SYSROOT that `lean` and the toolchain's `folder`; and ELAN empty,
 * so Lake starts no elan.
 */
function pinnedSettings(pathName, path, bin, home, toolchain, lean, folder, windows) {
    // A Lean process's environment names the pinned toolchain, its home, lean and folder, puts its bin first on PATH, and leaves Lake no Lean or elan to pick on its own
    //@ ensures \result.length === 7
    //@ ensures \result[0].name === pathName
    //@ ensures path === "" ==> \result[0].value === bin
    //@ ensures path !== "" && windows ==> \result[0].value === bin + ";" + path
    //@ ensures path !== "" && !windows ==> \result[0].value === bin + ":" + path
    //@ ensures \result[1].name === "ELAN_HOME" && \result[1].value === home
    //@ ensures \result[2].name === "ELAN_TOOLCHAIN" && \result[2].value === toolchain
    //@ ensures \result[3].name === "LAKE_OVERRIDE_LEAN" && \result[3].value === "false"
    //@ ensures \result[4].name === "LEAN" && \result[4].value === lean
    //@ ensures \result[5].name === "LEAN_SYSROOT" && \result[5].value === folder
    //@ ensures \result[6].name === "ELAN" && \result[6].value === ""
    const separator = windows ? ";" : ":";
    const joined = path === "" ? bin : bin + separator + path;
    return [
        { name: pathName, value: joined },
        { name: "ELAN_HOME", value: home },
        { name: "ELAN_TOOLCHAIN", value: toolchain },
        { name: "LAKE_OVERRIDE_LEAN", value: "false" },
        { name: "LEAN", value: lean },
        { name: "LEAN_SYSROOT", value: folder },
        { name: "ELAN", value: "" },
    ];
}
/**
 * A toolchain's name, with the white space around it already taken off, split as elan reads it: the repository before
 * its first colon and the version after it, or Lean's own repository, leanprover/lean4, and the whole name when it has
 * no colon. The repository must be an owner and a name around one `/`; either may be empty here, and the caller
 * checks that each is a folder name.
 */
function toolchainParts(text) {
    // The parts rule splits a toolchain name at its first colon, or reads Lean's own repository when it has none, and takes the repository as an owner and a name only around exactly one slash
    //@ ensures text.indexOf(":") < 0 ==> \result.ok && \result.owner === "leanprover" && \result.name === "lean4" && \result.version === text
    //@ ensures text.indexOf(":") >= 0 ==> \result.version === text.slice(text.indexOf(":") + 1, text.length)
    //@ ensures text.indexOf(":") >= 0 ==> (\result.ok <==> exists(o: string, exists(n: string, o.indexOf("/") < 0 && n.indexOf("/") < 0 && o + "/" + n === text.slice(0, text.indexOf(":")))))
    //@ ensures text.indexOf(":") >= 0 && \result.ok ==> \result.owner + "/" + \result.name === text.slice(0, text.indexOf(":")) && \result.owner.indexOf("/") < 0 && \result.name.indexOf("/") < 0
    //@ ensures !\result.ok ==> \result.owner === "" && \result.name === ""
    const colon = text.indexOf(":");
    if (colon < 0)
        return { ok: true, owner: "leanprover", name: "lean4", version: text };
    const repository = text.slice(0, colon);
    const version = text.slice(colon + 1, text.length);
    const slash = repository.indexOf("/");
    if (slash < 0)
        return { ok: false, owner: "", name: "", version: version };
    const name = repository.slice(slash + 1, repository.length);
    if (name.indexOf("/") >= 0)
        return { ok: false, owner: "", name: "", version: version };
    return { ok: true, owner: repository.slice(0, slash), name: name, version: version };
}
/** Whether `c` is one ASCII digit. */
//@ pure
function isDigit(c) {
    // Note: the rule itself, so a proof that calls it reads its answer.
    //@ ensures \result <==> (c.length === 1 && c >= "0" && c <= "9")
    return c.length === 1 && c >= "0" && c <= "9";
}
/**
 * Where the run of ASCII digits in `s` that starts at `p` ends: `p` itself when none starts there. A specification,
 * recursive one character at a time: {@link digitsEndOf} reads the run with a loop.
 */
//@ pure
function digitsEnd(s, p) {
    // Note: the end of the longest run of digits from `p`, which each part of a release number is.
    //@ type p nat
    //@ type \result nat
    //@ decreases s.length - p
    //@ ensures p <= \result
    //@ ensures p <= s.length ==> \result <= s.length
    //@ ensures forall(k: nat, p <= k && k < \result ==> isDigit(s.slice(k, k + 1)))
    //@ ensures \result < s.length ==> !isDigit(s.slice(\result, \result + 1))
    if (p >= s.length || !isDigit(s.slice(p, p + 1)))
        return p;
    return digitsEnd(s, p + 1);
}
/**
 * Whether `t` is a release number as elan reads one: three runs of ASCII digits joined by dots, and then, for a release
 * candidate, `-rc` and a fourth run, with nothing after them. A specification, built on {@link digitsEnd}:
 * {@link releaseNumberOf} decides it with loops.
 */
//@ pure
function isReleaseNumber(t) {
    // The tag rule writes a bare release number with a v before it, keeps every other version as written, and refuses a channel, which names no version
    //@ ensures \result <==> exists(p: nat, exists(q: nat, exists(r: nat, 0 < p && p + 1 < q && q + 1 < r && r <= t.length && forall(k: nat, k < p ==> isDigit(t.slice(k, k + 1))) && t.slice(p, p + 1) === "." && forall(k: nat, p < k && k < q ==> isDigit(t.slice(k, k + 1))) && t.slice(q, q + 1) === "." && forall(k: nat, q < k && k < r ==> isDigit(t.slice(k, k + 1))) && (r === t.length || (t.slice(r, r + 3) === "-rc" && r + 3 < t.length && forall(k: nat, r + 3 <= k && k < t.length ==> isDigit(t.slice(k, k + 1))))))))
    const major = digitsEnd(t, 0);
    if (major === 0 || t.slice(major, major + 1) !== ".")
        return false;
    const minor = digitsEnd(t, major + 1);
    if (minor === major + 1 || t.slice(minor, minor + 1) !== ".")
        return false;
    const patch = digitsEnd(t, minor + 1);
    if (patch === minor + 1)
        return false;
    if (patch === t.length)
        return true;
    return t.slice(patch, patch + 3) === "-rc" && patch + 3 < t.length && digitsEnd(t, patch + 3) === t.length;
}
/** Where the run of ASCII digits in `s` that starts at `p` ends, as {@link digitsEnd} says, read with a loop. */
function digitsEndOf(s, p) {
    // Note: the loop that reads what digitsEnd specifies, so a long run of digits takes no stack.
    //@ type p nat
    //@ type \result nat
    //@ ensures \result === digitsEnd(s, p)
    //@ type at nat
    let at = p;
    while (at < s.length) {
        //@ invariant p <= at
        //@ invariant digitsEnd(s, at) === digitsEnd(s, p)
        //@ decreases s.length - at
        //@ done_with at < s.length ==> !isDigit(s.slice(at, at + 1))
        if (!isDigit(s.slice(at, at + 1)))
            break;
        at = at + 1;
    }
    return at;
}
/** Whether `t` is a release number, as {@link isReleaseNumber} says, decided with {@link digitsEndOf}'s loops. */
function releaseNumberOf(t) {
    // The tag rule writes a bare release number with a v before it, keeps every other version as written, and refuses a channel, which names no version
    //@ ensures \result === isReleaseNumber(t)
    const major = digitsEndOf(t, 0);
    if (major === 0 || t.slice(major, major + 1) !== ".")
        return false;
    const minor = digitsEndOf(t, major + 1);
    if (minor === major + 1 || t.slice(minor, minor + 1) !== ".")
        return false;
    const patch = digitsEndOf(t, minor + 1);
    if (patch === minor + 1)
        return false;
    if (patch === t.length)
        return true;
    if (t.slice(patch, patch + 3) !== "-rc" || patch + 3 >= t.length)
        return false;
    const candidate = digitsEndOf(t, patch + 3);
    return candidate === t.length;
}
function toolchainTag(version) {
    // The tag rule writes a bare release number with a v before it, keeps every other version as written, and refuses a channel, which names no version
    //@ ensures isReleaseNumber(version) ==> \result.tag === "v" + version
    //@ ensures !isReleaseNumber(version) ==> \result.tag === version
    //@ ensures \result.ok <==> (\result.tag !== "stable" && \result.tag !== "nightly" && \result.tag !== "beta")
    const release = releaseNumberOf(version);
    const tag = release ? "v" + version : version;
    return { ok: tag !== "stable" && tag !== "nightly" && tag !== "beta", tag: tag };
}
// The spot functions of the rules whose contracts name a helper (replacedName, leanOverrides and isReleaseNumber) sit
// here: lsc writes an imported function's contract into another module with those helpers unqualified and without
// their module, so such a spot in toolchain-rules.test.ts can't build. The refuted spots there call these. The parts
// rule's contract names none, so its spots are in toolchain-rules.test.ts, proved from its contract alone.
// pdd_spot: a variable Lake doesn't read is kept.
//@ ensures \result === true
function spotKeepsOtherVariable() {
    const kept = keptVariables(["HOME", "LEAN_CC"]);
    return kept[0];
}
// pdd_spot: a variable Lake reads to pick a compiler is dropped.
//@ ensures \result === false
function spotDropsOverride() {
    const kept = keptVariables(["HOME", "LEAN_CC"]);
    return kept[1];
}
// pdd_spot: an inherited ELAN_TOOLCHAIN is dropped.
//@ ensures \result === false
function spotDropsToolchainVariable() {
    const kept = keptVariables(["ELAN_TOOLCHAIN"]);
    return kept[0];
}
// pdd_spot: an inherited PATH is dropped, since the toolchain's own PATH replaces it.
//@ ensures \result === false
function spotDropsPath() {
    const kept = keptVariables(["PATH"]);
    return kept[0];
}
// pdd_spot: a name that only starts with one Lake reads is kept.
//@ ensures \result === true
function spotKeepsLongerName() {
    const kept = keptVariables(["LEAN_CCX"]);
    return kept[0];
}
// pdd_spot: on Windows the toolchain's bin comes first on PATH, before the PATH the environment had, after a semicolon.
//@ ensures \result === "C:\\lean\\bin;C:\\Windows"
function spotPathFirstOnWindows() {
    return pinnedSettings("Path", "C:\\Windows", "C:\\lean\\bin", "C:\\elan", "leanprover/lean4:v4.34.0", "C:\\lean\\bin\\lean.exe", "C:\\lean", true)[0].value;
}
// pdd_spot: with no PATH in the environment, PATH is the toolchain's bin alone.
//@ ensures \result === "/lean/bin"
function spotPathAloneWhenEmpty() {
    return pinnedSettings("PATH", "", "/lean/bin", "/elan", "leanprover/lean4:v4.34.0", "/lean/bin/lean", "/lean", false)[0].value;
}
// pdd_spot: PATH keeps the spelling the environment gave it.
//@ ensures \result === "Path"
function spotPathKeepsSpelling() {
    return pinnedSettings("Path", "C:\\Windows", "C:\\lean\\bin", "C:\\elan", "leanprover/lean4:v4.34.0", "C:\\lean\\bin\\lean.exe", "C:\\lean", true)[0].name;
}
// pdd_spot: ELAN_TOOLCHAIN names the pinned toolchain.
//@ ensures \result === "leanprover/lean4:v4.34.0"
function spotNamesPinnedToolchain() {
    return pinnedSettings("PATH", "/usr/bin", "/lean/bin", "/elan", "leanprover/lean4:v4.34.0", "/lean/bin/lean", "/lean", false)[2].value;
}
// pdd_spot: LAKE_OVERRIDE_LEAN is false, so Lake uses the Lean beside it.
//@ ensures \result === "false"
function spotOverrideLeanOff() {
    return pinnedSettings("PATH", "/usr/bin", "/lean/bin", "/elan", "leanprover/lean4:v4.34.0", "/lean/bin/lean", "/lean", false)[3].value;
}
// pdd_spot: ELAN is empty, so Lake starts no elan.
//@ ensures \result === ""
function spotElanEmpty() {
    return pinnedSettings("PATH", "/usr/bin", "/lean/bin", "/elan", "leanprover/lean4:v4.34.0", "/lean/bin/lean", "/lean", false)[6].value;
}
// pdd_spot: the first spelling of PATH is the one whose value PATH keeps.
//@ ensures \result === 1
function spotFirstPath() {
    return pathIndex(["HOME", "PATH", "PATH"]);
}
// pdd_spot: with no PATH, the index is the number of variables.
//@ ensures \result === 2
function spotNoPath() {
    return pathIndex(["HOME", "LANG"]);
}
// pdd_spot: a bare release number reads as its v tag.
//@ ensures \result === "v4.20.0"
function spotBareRelease() {
    const read = toolchainTag("4.20.0");
    return read.tag;
}
// pdd_spot: a bare release candidate reads as its v tag.
//@ ensures \result === "v4.20.0-rc2"
function spotReleaseCandidate() {
    const read = toolchainTag("4.20.0-rc2");
    return read.tag;
}
// pdd_spot: a release written with its v stays as written.
//@ ensures \result === "v4.34.0"
function spotTaggedRelease() {
    const read = toolchainTag("v4.34.0");
    return read.tag;
}
// pdd_spot: two parts are no release number, and stay as written.
//@ ensures \result === "4.20"
function spotTwoParts() {
    const read = toolchainTag("4.20");
    return read.tag;
}
// pdd_spot: -rc with no number after it is no release number.
//@ ensures \result === "4.20.0-rc"
function spotRcWithoutNumber() {
    const read = toolchainTag("4.20.0-rc");
    return read.tag;
}
// pdd_spot: a channel names no toolchain.
//@ ensures \result === false
function spotChannel() {
    const read = toolchainTag("stable");
    return read.ok;
}
// pdd_spot: a dated nightly is a tag, not a channel.
//@ ensures \result === true
function spotDatedNightly() {
    const read = toolchainTag("nightly-2026-11-01");
    return read.ok;
}
// pdd_spot: on Linux and macOS the toolchain's bin comes first on a nonempty PATH, before it, after a colon.
//@ ensures \result === "/lean/bin:/usr/bin:/bin"
function spotPathFirstOnPosix() {
    return pinnedSettings("PATH", "/usr/bin:/bin", "/lean/bin", "/elan", "leanprover/lean4:v4.34.0", "/lean/bin/lean", "/lean", false)[0].value;
}
// pdd_spot: ELAN_HOME is the elan home checked.
//@ ensures \result === "/elan"
function spotElanHome() {
    return pinnedSettings("PATH", "/usr/bin", "/lean/bin", "/elan", "leanprover/lean4:v4.34.0", "/lean/bin/lean", "/lean", false)[1].value;
}
// pdd_spot: LEAN is the pinned toolchain's own lean.
//@ ensures \result === "/lean/bin/lean"
function spotLeanProgram() {
    return pinnedSettings("PATH", "/usr/bin", "/lean/bin", "/elan", "leanprover/lean4:v4.34.0", "/lean/bin/lean", "/lean", false)[4].value;
}
// pdd_spot: LEAN_SYSROOT is the pinned toolchain's folder.
//@ ensures \result === "/lean"
function spotLeanSysroot() {
    return pinnedSettings("PATH", "/usr/bin", "/lean/bin", "/elan", "leanprover/lean4:v4.34.0", "/lean/bin/lean", "/lean", false)[5].value;
}
return { leanOverrides, replacedName, keptVariables, pathIndex, pinnedSettings, toolchainParts, isDigit, isReleaseNumber, digitsEndOf, releaseNumberOf, toolchainTag, spotKeepsOtherVariable, spotDropsOverride, spotDropsToolchainVariable, spotDropsPath, spotKeepsLongerName, spotPathFirstOnWindows, spotPathAloneWhenEmpty, spotPathKeepsSpelling, spotNamesPinnedToolchain, spotOverrideLeanOff, spotElanEmpty, spotFirstPath, spotNoPath, spotBareRelease, spotReleaseCandidate, spotTaggedRelease, spotTwoParts, spotRcWithoutNumber, spotChannel, spotDatedNightly, spotPathFirstOnPosix, spotElanHome, spotLeanProgram, spotLeanSysroot };
})();

// backends/lean-kit/elan.ts
const module_backends_lean_kit_elan = (() => {
const { buildGuardLine, systemLine, systemProgramLine } = module_backends_system;
const { findUnzipLines, unzipLine } = module_backends_unzip_rules;
const { elanPin, elanToolchainFolder, leanToolchainPin } = module_backends_lean_kit_pins;
const { keptVariables, leanOverrides, pathIndex, pinnedSettings } = module_backends_lean_kit_toolchain_rules;
const { printedPath } = module_workflows_lib_printed_path;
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
 * from `release` with the system's own curl (`system_program`, and Windows' own curl under Git for Windows), reading no
 * curl configuration file (`--disable`, which curl takes only as its first argument), over https, and
 * compare its SHA-256 with the pin before anything else reads it. They expect `$work`, a folder of the script's own.
 */
function checkedDownload(what, release, archives) {
    const rows = targetsOf(archives).map(([target, patterns]) => `${patterns}) archive=${archives[target].file} pinned=${archives[target].sha256} ;;`);
    return [
        `case "$system" in ${rows.join(" ")} *) echo "${what} has no build for this machine ($system), so nothing was installed: pdd-kit installs it on ${Object.keys(archives).join(", ")}" >&2; exit 1 ;; esac`,
        `case "$system" in MINGW* | MSYS*) curl="$(system_run cygpath -u -S)/curl.exe" ;; *) curl="$(system_program curl)" || { echo "there is no curl in the system's folders, so nothing was installed" >&2; exit 1; } ;; esac`,
        `"$curl" --disable --proto '=https' --tlsv1.2 -sSfL -o "$work/$archive" "${release}/$archive"`,
        'sum="$(system_run sha256sum "$work/$archive" 2>/dev/null || system_run shasum -a 256 "$work/$archive")"',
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
    const refuse = `{ printf '%s\\n' "the environment's variable names can't be read, so elan didn't run and downloaded nothing" >&2; exit 1; }`;
    return [
        `spelling_names="$(LC_ALL=C system_run awk 'BEGIN { for (name in ENVIRON) print name }')" || ${refuse}`,
        `spelling_status=0; spelled="$(printf '%s\\n' "$spelling_names" | LC_ALL=C system_run grep -ixE '${names.join("|")}')" || spelling_status=$?`,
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
    const refuse = (what) => `{ printf '%s\\n' "${what}, so elan didn't run and downloaded nothing: set ELAN_HOME to an absolute path" >&2; exit 1; }`;
    return [
        'case "$(system_run uname -s)" in MINGW* | MSYS* | CYGWIN*) windows=1 ;; *) windows= ;; esac',
        'if [ -n "${ELAN_HOME+set}" ]; then elan_home="$ELAN_HOME"; named=ELAN_HOME; else elan_home="${HOME:-}"; named=HOME; fi',
        `case "$named:$elan_home" in ELAN_HOME:) ${refuse(homeRefusals.emptyElanHome)} ;; HOME:) ${refuse(homeRefusals.emptyHome)} ;; *[[:cntrl:]]*) ${refuse(`$named ${homeRefusals.control}`)} ;; esac`,
        '[ -z "$windows" ] || elan_home="$(system_run cygpath -w "$elan_home")"',
        `case "$windows:$elan_home" in :/*:*) ${refuse(`$named ${homeRefusals.separator}`)} ;; :/*) ;; 1:*";"*) ${refuse(`$named ${homeRefusals.separator}`)} ;; 1:[A-Za-z]:[/\\\\]* | 1:\\\\\\\\[!/\\\\]*[/\\\\][!/\\\\]*) ;; *) ${refuse(`$named ${homeRefusals.relative}`)} ;; esac`,
        'if [ "$named" = ELAN_HOME ]; then :; elif [ -n "$windows" ]; then elan_home="$elan_home\\.elan"; else elan_home="$elan_home/.elan"; fi',
        // Every other spelling of ELAN_HOME goes before the one checked is exported: a shell tells them apart, but Windows
        // reads names in any case, so elan there could read another.
        unsetEverySpelling(["ELAN_HOME"]),
        'ELAN_HOME="$elan_home"',
        "export ELAN_HOME",
        // The same folder as this shell's own tools spell it, for the lines after these: under Git for Windows, cygpath -u's
        // spelling of the one ELAN_HOME exported.
        'if [ -n "$windows" ]; then elan_dir="$(system_run cygpath -u "$ELAN_HOME")"; else elan_dir="$ELAN_HOME"; fi',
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
        systemProgramLine,
        systemLine,
        buildGuardLine(`Lean ${leanToolchainPin.version}`, Object.keys(leanToolchainPin.archives), targetsOf(leanToolchainPin.archives)),
        "if command -v elan >/dev/null; then exit 0; fi",
        ...elanHomeLines(),
        'work="$(system_run mktemp -d)"',
        "trap 'system_run rm -rf \"$work\"' EXIT",
        ...checkedDownload(`elan ${elanPin.version}`, `https://github.com/leanprover/elan/releases/download/v${elanPin.version}`, elanPin.archives),
        'system_run mkdir "$work/elan"',
        ...findUnzipLines(),
        `case "$archive" in *.zip) ${unzipLine('"$work/$archive"', '"$work/elan"')} ;; *) system_run tar -xzf "$work/$archive" -C "$work/elan" ;; esac`,
        'init="$work/elan/elan-init"',
        '[ -f "$init" ] || init="$init.exe"',
        '"$init" -y --default-toolchain none',
        'bin="$elan_dir/bin"',
        'case "$system" in MINGW* | MSYS*) bin="$(system_run cygpath -w "$bin")" ;; esac',
        `[ -z "\${GITHUB_PATH:-}" ] || printf '%s\\n' "$bin" >> "$GITHUB_PATH"`,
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
        systemProgramLine,
        ...elanHomeLines(),
        'toolchains="$elan_dir/toolchains"',
        `dest="$toolchains/${elanToolchainFolder(leanToolchainPin.toolchain)}"`,
        'if [ -e "$dest" ]; then exit 0; fi',
        systemLine,
        'system_run mkdir -p "$toolchains"',
        'work="$(system_run mktemp -d "$toolchains/.pdd-kit-lean.XXXXXX")"',
        "trap 'system_run rm -rf \"$work\"' EXIT",
        ...checkedDownload(`Lean ${leanToolchainPin.version}`, `https://github.com/leanprover/lean4/releases/download/v${leanToolchainPin.version}`, leanToolchainPin.archives),
        ...findUnzipLines(),
        unzipLine('"$work/$archive"', '"$work/lean"'),
        'set -- "$work/lean"/*',
        '[ "$#" = 1 ] && { [ -f "$1/bin/lean" ] || [ -f "$1/bin/lean.exe" ]; } || { echo "$archive holds no one toolchain folder with bin/lean, so nothing was installed" >&2; exit 1; }',
        'system_run mkdir "$work/place"',
        'system_run mv "$1" "$work/place/${dest##*/}"',
        `system_run mv "$work/place/\${dest##*/}" "$toolchains/" 2>/dev/null || { [ -f "$dest/bin/lean" ] || [ -f "$dest/bin/lean.exe" ]; } || { printf '%s\\n' "the toolchain couldn't be moved to $dest, and no toolchain with bin/lean is there, so nothing was installed" >&2; exit 1; }`,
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
        systemProgramLine,
        ...elanHomeLines(),
        `lean_home="$elan_dir/toolchains/${elanToolchainFolder(leanToolchainPin.toolchain)}"`,
        'lean_bin="$lean_home/bin"',
        'if [ -n "$windows" ]; then exe=.exe; else exe=; fi',
        'LAKE="$lean_bin/lake$exe"',
        'LEAN="$lean_bin/lean$exe"',
        `{ [ -f "$LAKE" ] && [ -x "$LAKE" ] && [ -f "$LEAN" ] && [ -x "$LEAN" ]; } || { printf '%s\\n' "${missingLean("$lean_home")}" >&2; exit 1; }`,
        // Every spelling of ELAN_TOOLCHAIN and of each variable Lake reads to pick a toolchain or a program goes (Windows reads
        // names in any case), then the pinned toolchain's own, as pinnedLeanChildEnvironment gives them.
        unsetEverySpelling(["ELAN_TOOLCHAIN", ...leanOverrides()]),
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
    const refusal = (says) => `printf '%s\\n' "$here/lean-toolchain ${says}, the toolchain PDD Kit pins and checks, so elan didn't run and downloaded nothing: name ${leanToolchainPin.toolchain} there" >&2`;
    return [
        `named="$(system_run sed -n '1s/[[:space:]]*$//p' lean-toolchain 2>/dev/null || :)"`,
        `[ "$named" = ${leanToolchainPin.toolchain} ] || { here="$(pwd | system_run tr -d '[:cntrl:]')"; if printf '%s\\n' "$named" | system_run grep -Eqx '${toolchainName.source.slice(1, -1).replaceAll("\\/", "/")}'; then ${refusal(`names $named, not ${leanToolchainPin.toolchain}`)}; else ${refusal(`doesn't name ${leanToolchainPin.toolchain}`)}; fi; exit 1; }`,
    ];
}
/**
 * The environment for every Lean and Lake process pdd-kit starts: `env` without any spelling of PATH, ELAN_HOME,
 * ELAN_TOOLCHAIN or `leanOverrides` (Windows reads names in any case), then the pinned toolchain's own: its `bin` first
 * on PATH, ELAN_HOME the home checked, ELAN_TOOLCHAIN naming it, LAKE_OVERRIDE_LEAN false, so Lake uses the Lean beside
 * it, LEAN and LEAN_SYSROOT that lean and the toolchain's folder, and ELAN empty, so Lake starts no elan. Which variables
 * go, and what the toolchain's own are, are toolchain-rules.ts's rules; each name is compared in upper case as Node
 * writes it.
 */
function pinnedLeanChildEnvironment(env, pinned, platform = process.platform) {
    const entries = Object.entries(env);
    const uppers = entries.map(([name]) => name.toUpperCase());
    const kept = keptVariables(uppers);
    const [pathName, path] = entries[pathIndex(uppers)] ?? ["PATH", undefined];
    const settings = pinnedSettings(pathName, path ?? "", pinned.bin, pinned.home, leanToolchainPin.toolchain, pinned.lean, pinned.folder, platform === "win32");
    return Object.fromEntries([...entries.filter((_, at) => kept[at]), ...settings.map(({ name, value }) => [name, value])]);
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
        return { problem: `${printedPath(shown)} ${says}, the toolchain PDD Kit pins and checks, so elan didn't run and downloaded nothing: name ${leanToolchainPin.toolchain} there` };
    }
    return pinnedLeanInstalled(env, process.platform);
}
return { elanInstallLines, leanToolchainInstallLines, pinnedLeanLines, pinnedLeanPackageLines, pinnedLeanChildEnvironment, pinnedLeanInstalled, pinnedLeanEnvironment };
})();

// readers/lean-commands-rules.ts
const module_readers_lean_commands_rules = (() => {
/**
 * Where each line of the reading of a Lean file's commands goes (readers/lean-commands.ts), given what the line holds:
 * the order the reading prints its lines in decides which is the file's header, which are its commands, which is their
 * count and which is the error Lean reported, and every other line that isn't blank is unread. lean-commands.ts reads
 * each line's JSON and checks its shape; this file only places the lines, so LemmaScript proves it.
 *
 * A line's kind, as lean-commands.ts reads it: 0 for a line of nothing but blanks, 1 for one that isn't JSON, 2 for a
 * header, 3 for a command, 4 for the count of commands, 5 for an error Lean reported, and 6 for any other JSON. Any
 * other number is read as 6 is.
 */
/**
 * Where the lines of kinds `kinds` go. The first header is the file's header, unless a command came before it; each
 * command before the count is one of the file's commands; the first count is the count; and the first error is Lean's
 * error. Each later error is an error too, and is left out: Lean's first one stops the reading. Every other line that
 * isn't blank is unread: a line that isn't JSON or is no line the reading prints, a header after the header or after a
 * command, and a command or a count after the count.
 */
function placeLines(kinds) {
    // Each line but a blank one or a later error is the header, a command, the count, the error or unread; the header precedes the commands, they the count, each first of its kind.
    //@ ensures \result.header === -1 || (0 <= \result.header && \result.header < kinds.length && kinds[\result.header] === 2)
    //@ ensures \result.count === -1 || (0 <= \result.count && \result.count < kinds.length && kinds[\result.count] === 4)
    //@ ensures \result.error === -1 || (0 <= \result.error && \result.error < kinds.length && kinds[\result.error] === 5)
    //@ ensures forall(k: nat, k < \result.records.length ==> 0 <= \result.records[k] && \result.records[k] < kinds.length && kinds[\result.records[k]] === 3)
    //@ ensures forall(k: nat, k < \result.unread.length ==> 0 <= \result.unread[k] && \result.unread[k] < kinds.length && kinds[\result.unread[k]] !== 0 && kinds[\result.unread[k]] !== 5)
    //@ ensures forall(k: nat, k + 1 < \result.records.length ==> \result.records[k] < \result.records[k + 1])
    //@ ensures forall(k: nat, k + 1 < \result.unread.length ==> \result.unread[k] < \result.unread[k + 1])
    //@ ensures forall(k: nat, k < \result.records.length ==> \result.header < \result.records[k] && (\result.count === -1 || \result.records[k] < \result.count))
    //@ ensures forall(k: nat, k < \result.unread.length ==> \result.unread[k] !== \result.header && \result.unread[k] !== \result.count)
    //@ ensures forall(k: nat, k < \result.unread.length && kinds[\result.unread[k]] === 3 ==> 0 <= \result.count && \result.count < \result.unread[k])
    //@ ensures forall(p: nat, p < kinds.length && kinds[p] !== 0 && kinds[p] !== 5 ==> p === \result.header || p === \result.count || exists(k: nat, k < \result.records.length && \result.records[k] === p) || exists(k: nat, k < \result.unread.length && \result.unread[k] === p))
    //@ ensures forall(p: nat, p < kinds.length && kinds[p] === 3 && (\result.count === -1 || p < \result.count) ==> exists(k: nat, k < \result.records.length && \result.records[k] === p))
    //@ ensures forall(p: nat, p < kinds.length && kinds[p] === 2 ==> (0 <= \result.header && \result.header <= p) || exists(k: nat, k < \result.records.length && \result.records[k] < p))
    //@ ensures forall(p: nat, p < kinds.length && kinds[p] === 4 ==> 0 <= \result.count && \result.count <= p)
    //@ ensures forall(p: nat, p < kinds.length && kinds[p] === 5 ==> 0 <= \result.error && \result.error <= p)
    //@ type at nat
    let header = -1;
    let count = -1;
    let error = -1;
    const records = [];
    const unread = [];
    let at = 0;
    while (at < kinds.length) {
        //@ invariant 0 <= at && at <= kinds.length
        //@ invariant header === -1 || (0 <= header && header < at && kinds[header] === 2)
        //@ invariant count === -1 || (0 <= count && count < at && kinds[count] === 4)
        //@ invariant error === -1 || (0 <= error && error < at && kinds[error] === 5)
        //@ invariant forall(k: nat, k < records.length ==> 0 <= records[k] && records[k] < at && kinds[records[k]] === 3)
        //@ invariant forall(k: nat, k < unread.length ==> 0 <= unread[k] && unread[k] < at && kinds[unread[k]] !== 0 && kinds[unread[k]] !== 5)
        //@ invariant forall(k: nat, k + 1 < records.length ==> records[k] < records[k + 1])
        //@ invariant forall(k: nat, k + 1 < unread.length ==> unread[k] < unread[k + 1])
        //@ invariant forall(k: nat, k < records.length ==> header < records[k] && (count === -1 || records[k] < count))
        //@ invariant forall(k: nat, k < unread.length ==> unread[k] !== header && unread[k] !== count)
        //@ invariant forall(k: nat, k < unread.length && kinds[unread[k]] === 3 ==> 0 <= count && count < unread[k])
        //@ invariant forall(p: nat, p < at && kinds[p] !== 0 && kinds[p] !== 5 ==> p === header || p === count || exists(k: nat, k < records.length && records[k] === p) || exists(k: nat, k < unread.length && unread[k] === p))
        //@ invariant forall(p: nat, p < at && kinds[p] === 3 && (count === -1 || p < count) ==> exists(k: nat, k < records.length && records[k] === p))
        //@ invariant forall(p: nat, p < at && kinds[p] === 2 ==> (0 <= header && header <= p) || exists(k: nat, k < records.length && records[k] < p))
        //@ invariant forall(p: nat, p < at && kinds[p] === 4 ==> 0 <= count && count <= p)
        //@ invariant forall(p: nat, p < at && kinds[p] === 5 ==> 0 <= error && error <= p)
        //@ decreases kinds.length - at
        const kind = kinds[at];
        if (kind === 0) {
            at = at + 1;
        }
        else if (kind === 2 && header < 0 && records.length === 0) {
            header = at;
            at = at + 1;
        }
        else if (kind === 3 && count < 0) {
            records.push(at);
            at = at + 1;
        }
        else if (kind === 4 && count < 0) {
            count = at;
            at = at + 1;
        }
        else if (kind === 5) {
            if (error < 0) {
                error = at;
            }
            at = at + 1;
        }
        else {
            unread.push(at);
            at = at + 1;
        }
    }
    return { header, records, count, error, unread };
}
// pdd_spot: a header, two commands and their count are the header, the commands and the count, and nothing is unread.
//@ ensures \result === true
function spotWholeReading() {
    const placed = placeLines([2, 3, 3, 4]);
    return placed.header === 0 && placed.records.length === 2 && placed.records[0] === 1 && placed.records[1] === 2
        && placed.count === 3 && placed.error === -1 && placed.unread.length === 0;
}
// pdd_spot: a blank line is in no place, and unread neither.
//@ ensures \result === true
function spotBlankLeftOut() {
    const placed = placeLines([0, 2, 0]);
    return placed.header === 1 && placed.records.length === 0 && placed.count === -1 && placed.unread.length === 0;
}
// pdd_spot: a header after a command is unread, the file's header is none, and the command stays a command.
//@ ensures \result === true
function spotHeaderAfterCommandUnread() {
    const placed = placeLines([3, 2]);
    return placed.header === -1 && placed.records.length === 1 && placed.records[0] === 0 && placed.unread.length === 1
        && placed.unread[0] === 1;
}
// pdd_spot: a command after the count is unread.
//@ ensures \result === true
function spotCommandAfterCountUnread() {
    const placed = placeLines([3, 4, 3]);
    return placed.records.length === 1 && placed.count === 1 && placed.unread.length === 1 && placed.unread[0] === 2;
}
// pdd_spot: Lean's first error is its error, a later one is left out, and neither is unread.
//@ ensures \result === true
function spotFirstErrorKept() {
    const placed = placeLines([5, 5]);
    return placed.error === 0 && placed.unread.length === 0;
}
// pdd_spot: a line that isn't JSON, and a JSON line that is none the reading prints, are unread.
//@ ensures \result === true
function spotStrangeLinesUnread() {
    const placed = placeLines([1, 6, 9]);
    return placed.unread.length === 3 && placed.unread[0] === 0 && placed.unread[1] === 1 && placed.unread[2] === 2;
}
return { placeLines, spotWholeReading, spotBlankLeftOut, spotHeaderAfterCommandUnread, spotCommandAfterCountUnread, spotFirstErrorKept, spotStrangeLinesUnread };
})();

// readers/lean-commands.ts
const module_readers_lean_commands = (() => {
const { printedText } = module_workflows_lib_printed_path;
/**
 * A reader of what the LemmaScript trust account's reading of a Lean file, command by command, prints (`commandsProgram`,
 * run with `lean --run`): one JSON object a line. The first gives the file's header: the byte after its last token, each
 * import it read as another module, by its range and that module, and whether it imported one the file doesn't. Each next
 * line is a command (the commands its `in`s chain, each with its syntax kind and range, and the ranges of its arguments
 * when the reading gives them), and the last counts the commands. In their place, a line can give the error Lean reported reading the file.
 * A range is a pair of UTF-8 byte offsets, of a source's first byte and of the byte after it. The reader reads its input
 * whole: a line that is none of these is returned as unread, on which the caller refuses rather than guess where a command
 * starts or ends. Which line is which, by their order, is lean-commands-rules.ts's to decide, as LemmaScript proves it.
 */
const { placeLines } = module_readers_lean_commands_rules;
const isRange = (value) => Array.isArray(value) && value.length === 2 && value.every(Number.isSafeInteger) && 0 <= value[0] && value[0] <= value[1];
const isRenamed = (value) => typeof value === "object" && value !== null && typeof value.module === "string" && isRange(value.range);
const isPart = (value) => typeof value === "object" && value !== null && typeof value.kind === "string" && isRange(value.range);
/**
 * What one line holds, by its JSON's shape alone: blanks (0), no JSON (1), a header (2), a command (3), the count (4),
 * an error (5) or any other JSON (6). Where the line goes, by the lines before it, is lean-commands-rules.ts's to decide.
 */
function lineOf(line) {
    if (line.trim() === "")
        return { kind: 0, entry: {} };
    let value;
    try {
        value = JSON.parse(line);
    }
    catch {
        return { kind: 1, entry: {} };
    }
    const entry = (typeof value === "object" && value !== null ? value : {});
    const keys = Object.keys(entry).sort().join(",");
    if (keys === "added,header,renamed" && Number.isSafeInteger(entry.header) && entry.header >= 0 && Array.isArray(entry.renamed) && entry.renamed.every(isRenamed) && typeof entry.added === "boolean")
        return { kind: 2, entry };
    if ((keys === "parts" || keys === "args,parts") && Array.isArray(entry.parts) && entry.parts.length && entry.parts.every(isPart)
        && (entry.args === undefined || Array.isArray(entry.args) && entry.args.every(arg => arg === null || isRange(arg))))
        return { kind: 3, entry };
    if (keys === "commands" && Number.isSafeInteger(entry.commands))
        return { kind: 4, entry };
    if (keys === "error" && typeof entry.error?.text === "string" && (entry.error.line === undefined || Number.isSafeInteger(entry.error.line)))
        return { kind: 5, entry };
    return { kind: 6, entry };
}
/** `stdout`, the reading's output, read whole. */
function readLeanCommands(stdout) {
    const texts = stdout.split("\n");
    const lines = texts.map(lineOf);
    const placed = placeLines(lines.map(line => line.kind));
    const at = (index) => lines[index].entry;
    const header = placed.header < 0 ? undefined : at(placed.header);
    const error = placed.error < 0 ? undefined : at(placed.error).error;
    return {
        header: header === undefined ? undefined : { end: header.header, renamed: header.renamed, added: header.added },
        records: placed.records.map(index => {
            const { parts, args } = at(index);
            return { parts: parts, ...args === undefined ? {} : { args: args } };
        }),
        count: placed.count < 0 ? undefined : at(placed.count).commands,
        error: error === undefined ? undefined : { line: error.line, text: error.text },
        // A line the reading can't place is Lean's own text, which a refusal quotes, so each control in it is written as \u{…}.
        unread: placed.unread.map(index => printedText(texts[index])),
    };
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
 * and the folders joined by `;`. childEnv and programEnvironment in program-launch.ts write a child's PATH with it.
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
 * The text of a POSIX PATH that holds exactly `folders`, in their order, joined by `:`. programEnvironment in
 * program-launch.ts writes a child's PATH with it. An empty list encodes to `""`: a caller with no admissible folder
 * left refuses to look a program up on PATH at all, since an empty PATH, or none, still lets a bare name be found.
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

// launch-args-rules.ts
const module_launch_args_rules = (() => {
/**
 * How the door starts Git for Windows' sh with an `sh -c` script (`launchArgs` in program-launch.ts). The script goes
 * to sh in its environment, and sh's own command line holds `-c`, `scriptFromVariable`, a script of pdd-kit's own, and
 * then every argument that came after the script, each as it was given, in order. sh reads those arguments only as its
 * positional parameters: none of them, a path read from the environment among them, is ever text sh runs as code.
 */
/**
 * What sh runs in place of a script `launchArgs` passes in `PDD_KIT_SH_SCRIPT`: the script as a new sh's own `-c`
 * script, with this sh's `$0` and arguments, once the variable is unset, so it is never in the new sh's environment.
 * One MSYS2 program passes another its arguments whole, with no Windows command line between them.
 */
const scriptFromVariable = 'set -- "$PDD_KIT_SH_SCRIPT" "$0" "$@"; unset PDD_KIT_SH_SCRIPT; exec /bin/sh -c "$@"';
/**
 * Whether a start hands its script to sh in the environment: on Windows (`windows`), to the sh pdd-kit selects
 * (`toSh`), with `-c` and a script as its first two arguments.
 */
function scriptViaVariable(windows, toSh, args) {
    //@ ensures \result <==> (windows && toSh && args.length >= 2 && args[0] === "-c")
    return windows && toSh && args.length >= 2 && args[0] === "-c";
}
/**
 * The arguments sh starts with once its script is in the environment: `-c` and `scriptFromVariable` in place of `-c`
 * and the script, and every argument after the script as it was, at the same place, so sh reads each as the same
 * positional parameter the script would have read.
 */
function argsAfterScript(args) {
    //@ type i nat
    //@ requires args.length >= 2
    //@ ensures \result.length === args.length
    //@ ensures \result[0] === "-c" && \result[1] === scriptFromVariable
    //@ ensures forall(k: nat, 2 <= k && k < args.length ==> \result[k] === args[k])
    const out = ["-c", scriptFromVariable];
    let i = 2;
    while (i < args.length) {
        //@ invariant 2 <= i && i <= args.length
        //@ invariant out.length === i
        //@ invariant out[0] === "-c" && out[1] === scriptFromVariable
        //@ invariant forall(k: nat, 2 <= k && k < i ==> out[k] === args[k])
        //@ decreases args.length - i
        out.push(args[i]);
        i = i + 1;
    }
    return out;
}
// pdd_spot: on Windows, to the sh pdd-kit selects, a script goes in the environment.
//@ ensures \result === true
function spotScriptViaVariable() {
    return scriptViaVariable(true, true, ["-c", "echo \"$1\"", "C:\\x"]);
}
// pdd_spot: a start that isn't on Windows keeps its script on the command line.
//@ ensures \result === false
function spotKeptOffWindows() {
    return scriptViaVariable(false, true, ["-c", "echo \"$1\"", "/x"]);
}
// pdd_spot: a start of another program keeps its arguments.
//@ ensures \result === false
function spotKeptForAnotherProgram() {
    return scriptViaVariable(true, false, ["-c", "echo", "x"]);
}
// pdd_spot: an sh run with no -c script keeps its arguments.
//@ ensures \result === false
function spotKeptWithoutScript() {
    return scriptViaVariable(true, true, ["-l", "x"]);
}
// pdd_spot: a path the script takes, shell syntax in its name, stays the first positional parameter, as given.
//@ ensures \result === "C:\\Users\\x\\$(touch y);z"
function spotPathStaysParameter() {
    const args = argsAfterScript(["-c", "cd \"$1\"", "C:\\Users\\x\\$(touch y);z"]);
    return args.length > 2 ? args[2] : "";
}
// pdd_spot: sh's own command line holds pdd-kit's script, never the one it is handed.
//@ ensures \result === "set -- \"$PDD_KIT_SH_SCRIPT\" \"$0\" \"$@\"; unset PDD_KIT_SH_SCRIPT; exec /bin/sh -c \"$@\""
function spotOwnScriptOnly() {
    const args = argsAfterScript(["-c", "rm -rf \"$1\"", "x"]);
    return args.length > 1 ? args[1] : "";
}
return { scriptFromVariable, scriptViaVariable, argsAfterScript, spotScriptViaVariable, spotKeptOffWindows, spotKeptForAnotherProgram, spotKeptWithoutScript, spotPathStaysParameter, spotOwnScriptOnly };
})();

// backends/path-program.ts
const module_backends_path_program = (() => {
const { posixAbsoluteFolders, qualified, windowsAbsoluteFolders, windowsPathFolders } = module_backends_path_folders;
/**
 * The one of `env`'s spellings of PATH a program started with it gets, and the one a program is looked up in: on
 * Windows, where PATH's name has any case, the first in sort order, as Node hands it on.
 */
function pathName(env, platform) {
    return Object.keys(env).filter(name => platform === "win32" ? name.toUpperCase() === "PATH" : name === "PATH").sort()[0];
}
/**
 * The folders of `env`'s PATH that a program may come from, in their order: on Windows those that name their drive or
 * share (see `qualified`; `\folder` names neither), of the PATH spelling a program started with `env` gets
 * (`pathName`), elsewhere those that start with `/`. Never a relative or empty entry, which names a folder the command
 * runs in.
 */
function absolutePathFolders(env = process.env, platform = process.platform) {
    if (platform !== "win32")
        return posixAbsoluteFolders(env.PATH ?? "");
    const key = pathName(env, platform);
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
return { qualified, windowsPathFolders, pathName, absolutePathFolders, programOnPath, absolutePathLines };
})();

// backends/sh.ts
const module_backends_sh = (() => {
const { absolutePathFolders, qualified } = module_backends_path_program;
/**
 * The sh every POSIX system has, Git for Windows' shell included, by the path that no PATH lookup can change: a command
 * names it so, never `sh` alone, which a relative or empty PATH entry could find in the folder the command runs in.
 */
const posixSh = "/bin/sh";
/**
 * The sh that runs a backend's own command line, which is an sh script on every system: `posixSh` on Linux and macOS. On
 * Windows, Git for Windows' sh.exe by its absolute path, never cmd: the one in the Git folder of the git.exe on PATH
 * (Git's `cmd`, `bin` or `mingw64\bin` folder), else in Git's usual install folders. PATH is the spelling a program
 * started with `env` gets (`absolutePathFolders`), so the sh is the same one `launchArgs` finds in that program's
 * environment. Only a path that names its drive or its share counts, so a relative one is never found again in the
 * folder the check runs in. Undefined on Windows with none.
 */
function shProgram(platform = process.platform, env = process.env, exists = existsSync) {
    if (platform !== "win32")
        return posixSh;
    const roots = [];
    for (const folder of absolutePathFolders(env, platform)) {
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

// backends/windows-folder.ts
const module_backends_windows_folder = (() => {
/**
 * Where Windows' own programs are. It imports only Node's own modules, since the committed Verus gate carries it.
 */
/**
 * Windows' own programs' folder, `System32` in SystemRoot as `env` names it, in any spelling of its name; undefined
 * when SystemRoot isn't an absolute folder on a drive letter, `X:\…`: a UNC path (`\\server\share`), a device or
 * namespace path (`\\?\`, `\\.\`), a relative one, one with a `.` or `..` part or a `/`, and one holding `;` or `"`,
 * which PATH would read as more than one folder, are never it. pdd-kit takes it from the caller's own environment, as
 * it takes PATH: whoever can set it already runs programs as the caller. Every pdd-kit start of a Windows program finds
 * the folder here.
 */
function windowsFolder(env) {
    const name = Object.keys(env).filter(key => key.toUpperCase() === "SYSTEMROOT").sort()[0];
    const root = name === undefined ? undefined : env[name];
    if (root === undefined || !/^[A-Za-z]:\\[^\\]/.test(root) || /[;"/]/.test(root))
        return undefined;
    // Windows' own reading of the path takes out each `.` and `..` part and each doubled `\`: one it changes had them.
    if (win32.normalize(root) !== root)
        return undefined;
    return win32.join(root, "System32");
}
return { windowsFolder };
})();

// program-launch.ts
const module_program_launch = (() => {
const { posixPathText, windowsPathText } = module_backends_path_folders;
const { argsAfterScript, scriptViaVariable } = module_launch_args_rules;
const { absolutePathFolders, pathName, programOnPath, qualified } = module_backends_path_program;
const { shProgram } = module_backends_sh;
const { windowsFolder } = module_backends_windows_folder;
/** The environment variable that carries an `sh -c` script to sh on Windows (`launchArgs`). */
const scriptVariable = "PDD_KIT_SH_SCRIPT";
/**
 * The arguments and environment a start gives `file`, the program the door starts. They are `args` and `env` as
 * given, except for an `sh -c` script on Windows when `file` is the sh pdd-kit runs its scripts in, the Git for Windows
 * sh `shProgram` selects. Every other program keeps its arguments. Git for Windows' sh, an MSYS2 program, rebuilds its
 * arguments from the single command line Windows passes it, and reads a quoted word as a glob pattern (msys2-runtime's
 * `build_argv` and `globify`, winsup/cygwin/dcrt0.cc). That keeps at most 8,191 characters (MAXPATHLEN in
 * winsup/cygwin/glob.cc) and turns each `\\` not before a `"` into one backslash, so pulse-c's check, longer than that,
 * reached sh cut short. The script goes to sh in an environment variable instead, which Windows passes whole, as the
 * only variable of that name in any case, and sh runs `scriptFromVariable`. The script, and every program it runs, sees
 * the same environment, `$0` and arguments as anywhere else. Which starts move their script, and the arguments sh then
 * gets, are the proved rules of launch-args-rules.ts, which holds `scriptFromVariable` too: every argument after the
 * script reaches sh as the same positional parameter, never as text sh runs.
 */
function launchArgs(file, args, env, platform = process.platform, exists) {
    const sh = platform === "win32" ? shProgram(platform, env, exists) : undefined;
    const toSh = sh !== undefined && win32.normalize(file).toLowerCase() === win32.normalize(sh).toLowerCase();
    if (!scriptViaVariable(platform === "win32", toSh, [...args]))
        return { args: [...args], env };
    const others = Object.entries(env).filter(([name]) => name.toUpperCase() !== scriptVariable);
    return { args: argsAfterScript([...args]), env: { ...Object.fromEntries(others), [scriptVariable]: args[1] } };
}
/** Why a launch started nothing, when {@link resolveProgram} or {@link commandProgram} found no program for `program`. */
const notOnPath = (program) => `${program} isn't in any absolute folder of PATH, so it wasn't started`;
/**
 * `env` for a program pdd-kit starts. On Windows it sets NoDefaultCurrentDirectoryInExePath, which Microsoft documents
 * for this: a program that looks up another by its bare name, as cmd.exe does for each command of a .cmd or .bat file
 * (`node` in npm's shims), then searches PATH only, never first the folder it runs in, which can hold a program of the
 * same name. pdd-kit's plugin launchers and installer set it for the same reason. Its PATH keeps only the folders that
 * name their drive or share (`absolutePathFolders`), as `resolveProgram` reads it: the variable keeps the search out
 * of the folder only where PATH doesn't name it, and a relative entry names a folder wherever the program runs.
 * `windowsPathText` writes them, so the child's PATH reads back as exactly those folders. Each of the two is kept once:
 * of PATH's spellings, the one Node hands a child on Windows, the first in sort order. A PATH with no such folder, or
 * none at all, becomes Windows' own folder (`windowsFolder`, else `C:\\Windows\\System32`): an empty or missing PATH
 * names the folder a shell such as Git for Windows' sh runs in, and Node hands a child with none the parent's own.
 */
function childEnv(env = process.env, platform = process.platform) {
    if (platform !== "win32")
        return env;
    const path = Object.keys(env).filter(name => name.toUpperCase() === "PATH").sort()[0] ?? "Path";
    const others = Object.entries(env).filter(([name]) => !["PATH", "NODEFAULTCURRENTDIRECTORYINEXEPATH"].includes(name.toUpperCase()));
    const folders = absolutePathFolders({ [path]: env[path] }, platform);
    return { ...Object.fromEntries(others), [path]: folders.length ? windowsPathText(folders) : windowsFolder(env) ?? "C:\\Windows\\System32", NoDefaultCurrentDirectoryInExePath: "1" };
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
 * the folder it runs in either. `windowsPathText` or `posixPathText` writes them, so PATH reads back as exactly those
 * folders; with none, PATH is left out and the system's own default applies. Of PATH's spellings on Windows, the one
 * {@link pathName} picks is read and kept, the one a program is looked up in. A shell's startup state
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
        kept[path] = platform === "win32" ? windowsPathText(folders) : posixPathText(folders);
    }
    return childEnv(kept, platform);
}
/** Windows' command interpreter by an absolute path: ComSpec when it names one, else cmd.exe in SystemRoot's System32. */
function commandInterpreter(env) {
    const named = (wanted) => Object.entries(env).find(([name]) => name.toUpperCase() === wanted)?.[1];
    const comSpec = named("COMSPEC");
    if (comSpec !== undefined && qualified(comSpec))
        return comSpec;
    return win32.join(windowsFolder(env) ?? "C:\\Windows\\System32", "cmd.exe");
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
 * Windows' quoting as {@link invocation} decided it. On Windows, the sh pdd-kit selects gets an `sh -c` script as
 * {@link launchArgs} passes it. A shell, a different argv[0] or a caller's own quoting is refused, since each would
 * change what was checked: a program reads its name from argv[0], as bash does to act as sh.
 */
function prepared(program, args, options) {
    if (options.shell)
        throw new TypeError("pdd-kit never starts a program through a shell: start the shell itself as the program");
    if (options.argv0 !== undefined)
        throw new TypeError("pdd-kit starts a program under its own name: argv0 isn't taken");
    if (options.windowsVerbatimArguments !== undefined)
        throw new TypeError("the door decides how Windows hands a program its arguments: windowsVerbatimArguments isn't taken");
    const launch = launchArgs(program, args, programEnvironment(options.env ?? process.env, process.platform));
    const started = invocation(program, launch.args, launch.env);
    return { file: started.file, args: started.args, options: { ...options, env: launch.env, shell: false, windowsVerbatimArguments: started.verbatim } };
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
return { launchArgs, notOnPath, childEnv, searchPathOnly, resolveProgram, commandProgram, programAt, thisNode, programEnvironment, invocation, spawnProgram, spawnProgramSync, execProgram, execProgramSync };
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

// trust/ledger-record-rules.ts
const module_trust_ledger_record_rules = (() => {
/**
 * `ledger` with the obligation `fact` recorded: something the account has to check, of its kind and key, enumerated
 * from its source; and, when that source isn't one the ledger holds, `unknown`, the line refusing it.
 */
function withObligation(fact, ledger, unknown) {
    // Recording an obligation adds it with the kind, key and source given, so only evidence of that kind and key covers it, and a refusal exactly when its source wasn't given
    //@ ensures \result.obligations === ledger.obligations.concat([fact])
    //@ ensures ledger.sources.includes(fact.source) ==> \result.refusals === ledger.refusals
    //@ ensures !ledger.sources.includes(fact.source) ==> \result.refusals === ledger.refusals.concat([unknown])
    //@ ensures \result.sources === ledger.sources && \result.empty === ledger.empty && \result.evidence === ledger.evidence && \result.unread === ledger.unread && \result.incomplete === ledger.incomplete
    const refusals = !ledger.sources.includes(fact.source) ? ledger.refusals.concat([unknown]) : ledger.refusals;
    return { sources: ledger.sources, empty: ledger.empty, obligations: ledger.obligations.concat([fact]), evidence: ledger.evidence, refusals: refusals, unread: ledger.unread, incomplete: ledger.incomplete };
}
/** `ledger` with evidence recorded: what the tools' own output shows was checked, of `fact`'s kind and key, seen at its where. */
function withEvidence(fact, ledger) {
    // Recording evidence adds it with the kind and key given and no source, so it covers only an obligation of that kind and key, whatever source the obligation came from
    //@ ensures \result.evidence === ledger.evidence.concat([{ kind: fact.kind, key: fact.key, source: "", where: fact.where }])
    //@ ensures \result.sources === ledger.sources && \result.empty === ledger.empty && \result.obligations === ledger.obligations && \result.refusals === ledger.refusals && \result.unread === ledger.unread && \result.incomplete === ledger.incomplete
    const recorded = { kind: fact.kind, key: fact.key, source: "", where: fact.where };
    return { sources: ledger.sources, empty: ledger.empty, obligations: ledger.obligations, evidence: ledger.evidence.concat([recorded]), refusals: ledger.refusals, unread: ledger.unread, incomplete: ledger.incomplete };
}
/** `ledger` with `name` recorded as a source the account was given: added at the end, unless the ledger holds it. */
function withSource(name, ledger) {
    // Recording a source adds it at the end only when the ledger doesn't hold it, so each source is recorded once
    //@ ensures \result.sources.includes(name)
    //@ ensures ledger.sources.includes(name) ==> \result === ledger
    //@ ensures !ledger.sources.includes(name) ==> \result.sources === ledger.sources.concat([name])
    //@ ensures \result.empty === ledger.empty && \result.obligations === ledger.obligations && \result.evidence === ledger.evidence && \result.refusals === ledger.refusals && \result.unread === ledger.unread && \result.incomplete === ledger.incomplete
    // Note: a ledger whose sources are each recorded once keeps them so.
    //@ ensures forall(i: nat, forall(j: nat, i < j && j < ledger.sources.length ==> ledger.sources[i] !== ledger.sources[j])) ==> forall(i: nat, forall(j: nat, i < j && j < \result.sources.length ==> \result.sources[i] !== \result.sources[j]))
    if (!ledger.sources.includes(name)) {
        return { sources: ledger.sources.concat([name]), empty: ledger.empty, obligations: ledger.obligations, evidence: ledger.evidence, refusals: ledger.refusals, unread: ledger.unread, incomplete: ledger.incomplete };
    }
    return ledger;
}
/**
 * `ledger` with the source `name` declared to hold nothing to check, by its obligation source; and, when `name` isn't a
 * source the ledger holds, `unknown`, the line refusing it.
 */
function withNothingToCheck(name, ledger, unknown) {
    // Note: the declaration accounts for the source as ledger-rules' accountedFor reads it, and refuses a source the account wasn't given, as an obligation does.
    //@ ensures \result.empty === ledger.empty.concat([name])
    //@ ensures ledger.sources.includes(name) ==> \result.refusals === ledger.refusals
    //@ ensures !ledger.sources.includes(name) ==> \result.refusals === ledger.refusals.concat([unknown])
    //@ ensures \result.sources === ledger.sources && \result.obligations === ledger.obligations && \result.evidence === ledger.evidence && \result.unread === ledger.unread && \result.incomplete === ledger.incomplete
    const refusals = !ledger.sources.includes(name) ? ledger.refusals.concat([unknown]) : ledger.refusals;
    return { sources: ledger.sources, empty: ledger.empty.concat([name]), obligations: ledger.obligations, evidence: ledger.evidence, refusals: refusals, unread: ledger.unread, incomplete: ledger.incomplete };
}
/** `ledger` with `line`, a problem the account found, recorded as a refusal. */
function withRefusal(line, ledger) {
    // Recording a refusal, an unread record or an incomplete read adds its line and changes nothing else, so it only adds a problem and never removes one
    //@ ensures \result.refusals === ledger.refusals.concat([line])
    //@ ensures \result.sources === ledger.sources && \result.empty === ledger.empty && \result.obligations === ledger.obligations && \result.evidence === ledger.evidence && \result.unread === ledger.unread && \result.incomplete === ledger.incomplete
    return { sources: ledger.sources, empty: ledger.empty, obligations: ledger.obligations, evidence: ledger.evidence, refusals: ledger.refusals.concat([line]), unread: ledger.unread, incomplete: ledger.incomplete };
}
/** `ledger` with `line`, a tool record the account can't read, recorded as unread. */
function withUnread(line, ledger) {
    // Recording a refusal, an unread record or an incomplete read adds its line and changes nothing else, so it only adds a problem and never removes one
    //@ ensures \result.unread === ledger.unread.concat([line])
    //@ ensures \result.sources === ledger.sources && \result.empty === ledger.empty && \result.obligations === ledger.obligations && \result.evidence === ledger.evidence && \result.refusals === ledger.refusals && \result.incomplete === ledger.incomplete
    return { sources: ledger.sources, empty: ledger.empty, obligations: ledger.obligations, evidence: ledger.evidence, refusals: ledger.refusals, unread: ledger.unread.concat([line]), incomplete: ledger.incomplete };
}
/** `ledger` with `line`, a source the account couldn't read whole, recorded as incomplete. */
function withIncomplete(line, ledger) {
    // Recording a refusal, an unread record or an incomplete read adds its line and changes nothing else, so it only adds a problem and never removes one
    //@ ensures \result.incomplete === ledger.incomplete.concat([line])
    //@ ensures \result.sources === ledger.sources && \result.empty === ledger.empty && \result.obligations === ledger.obligations && \result.evidence === ledger.evidence && \result.refusals === ledger.refusals && \result.unread === ledger.unread
    return { sources: ledger.sources, empty: ledger.empty, obligations: ledger.obligations, evidence: ledger.evidence, refusals: ledger.refusals, unread: ledger.unread, incomplete: ledger.incomplete.concat([line]) };
}
return { withObligation, withEvidence, withSource, withNothingToCheck, withRefusal, withUnread, withIncomplete };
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
 * ledger this module made can be judged. Each record goes through ledger-record-rules.ts, which says what it adds. It
 * imports only those two rule files, so the committed trust gate can carry it.
 */
const { withEvidence, withIncomplete, withNothingToCheck, withObligation, withRefusal, withSource, withUnread } = module_trust_ledger_record_rules;
const { accountedFor, hasMatch, justified, problemCount } = module_trust_ledger_rules;
const { printedPath } = module_workflows_lib_printed_path;
/** The last line of an account that holds, which the prove command and CI read. */
const justifiedLine = "trust account: justified";
/** The line for an obligation no evidence covers. */
const uncoveredLine = (fact) => `UNPROVED   ${fact.where}  ${fact.kind} ${fact.key}: the tools' output holds no evidence for it`;
/**
 * An entry a reader couldn't read, as an account prints it: without the control sequences and characters a terminal acts
 * on (an ESC or 8-bit CSI sequence whole, then each C0 or C1 control and DEL), and at most 300 code points, ending in `…`
 * when cut, so a line a tool printed can neither drive the terminal nor flood the account.
 */
function displayed(entry) {
    // One pass that keeps at most 300 code points and stops at the 301st, so an entry's size never sets what it allocates.
    const csi = /(?:\u001b\[|\u009b)[0-?]*[ -/]*[@-~]/y;
    let shown = "";
    let kept = 0;
    for (let at = 0; at < entry.length;) {
        csi.lastIndex = at;
        if (csi.test(entry)) {
            at = csi.lastIndex;
            continue;
        }
        const point = entry.codePointAt(at);
        const width = point > 0xffff ? 2 : 1;
        if (point > 0x1f && (point < 0x7f || point > 0x9f)) {
            if (kept === 300)
                return `${shown}…`;
            shown += entry.slice(at, at + width);
            kept++;
        }
        at += width;
    }
    return shown;
}
/** The line refusing a source the account wasn't given, which an obligation or a declaration named. */
const unknownLine = (name) => `UNKNOWN    ${name}: not a source the account was given`;
/** The line for evidence that covers no obligation. */
const strayLine = (fact) => `STRAY      ${fact.where}  ${fact.kind} ${fact.key}: evidence for nothing the account had to check`;
/** One trust account's ledger. A new one has no source, so nothing it could be justified on. */
class TrustLedger {
    #facts = { sources: [], empty: [], obligations: [], evidence: [], refusals: [], unread: [], incomplete: [] };
    /**
     * Records `name`, an input the account was given, which it must account for: by an obligation enumerated from it, or
     * by its obligation source's word that it holds nothing to check. A name given again is recorded once.
     */
    source(name) {
        this.#facts = withSource(name, this.#facts);
    }
    /**
     * Records something the account has to check, enumerated from the source `from`: `kind` names what checks it, `key`
     * which one, so that evidence of the same kind and key, and only that, covers it; `where` is only shown. A source the
     * account wasn't given is a problem, and the line naming it comes back for the account to print.
     */
    obligation(from, kind, key, where) {
        const line = unknownLine(from);
        const known = this.#facts.sources.includes(from);
        this.#facts = withObligation({ kind, key, source: from, where }, this.#facts, line);
        return known ? undefined : line;
    }
    /** Records what the tools' own output shows was checked, for the obligation of the same kind and key. */
    evidence(kind, key, where) {
        this.#facts = withEvidence({ kind, key, source: "", where }, this.#facts);
    }
    /** Records a problem the account found, and gives back `line`, its line, for the account to print. */
    refusal(line) {
        this.#facts = withRefusal(line, this.#facts);
        return line;
    }
    /** Records a tool record the account can't read, and gives back `line`, its line, for the account to print. */
    unread(line) {
        this.#facts = withUnread(line, this.#facts);
        return line;
    }
    /** Records a source the account couldn't read whole, and gives back `line`, its line, for the account to print. */
    incomplete(line) {
        this.#facts = withIncomplete(line, this.#facts);
        return line;
    }
    /**
     * The records a tool-output reader read, after recording each record it couldn't read as unread, its line, `UNREAD`
     * and `subject` before the reader's own words, added to `lines` for the account to print.
     */
    records(read, subject, lines) {
        return this.readWhole(read, subject, lines).records;
    }
    /**
     * What a tool-output reader read, whole but for the entries it couldn't read, for a reader whose result holds more than
     * its records: each such entry is recorded as unread, its line, `UNREAD` and `subject` before the reader's own words as
     * an account can show them (`displayed`), added to `lines` for the account to print, and the rest of the result comes
     * back without them, so no account can count or fold them into another reason, with `complete`, whether there was
     * none: a caller that must not build on a reading in part stops on it.
     */
    readWhole(read, subject, lines) {
        const { unread, ...rest } = read;
        for (const entry of unread)
            lines.push(this.unread(`UNREAD     ${subject}: ${displayed(entry)}`));
        return { ...rest, complete: unread.length === 0 };
    }
    /**
     * Says that the obligation source read all of the source `name` and found nothing in it to check. Only that source
     * calls it, after reading everything: a read that fails records the source as incomplete instead. A source the account
     * wasn't given is a problem, and the line naming it comes back for the account to print.
     */
    nothingToCheck(name) {
        const line = unknownLine(name);
        const known = this.#facts.sources.includes(name);
        this.#facts = withNothingToCheck(name, this.#facts, line);
        return known ? undefined : line;
    }
    /**
     * The lines the verdict adds after the account's own, ending with its last line, and whether the account holds: a
     * line for a missing set of sources, each source not accounted for, each obligation no evidence of its kind and key
     * covers, and each piece of evidence that covers no obligation, then `trust account: justified` only when the ledger
     * has no problem at all, else how many. An account compared with a trust list (`against`, the list's file, as Verus's
     * earlier layout keeps one) ends `trust account: matches <file>` where it holds, else `trust account: DIFFERS from <file>`.
     */
    verdict(against) {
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
        if (against !== undefined)
            lines.push(holds ? `trust account: matches ${printedPath(against)}` : `trust account: DIFFERS from ${printedPath(against)}`);
        else
            lines.push(holds ? justifiedLine : `trust account: ${problemCount(facts)} problem(s): read the lines above`);
        return { lines, justified: holds };
    }
}
return { justifiedLine, TrustLedger };
})();

// backends/link-walk.ts
const module_backends_link_walk = (() => {
/**
 * The one walk pdd-kit makes below a folder that a tool writes by path itself, before its own use there by path. It
 * imports only Node's own modules and printed-path.ts, since the committed trust gates carry it.
 */
const { printedPath } = module_workflows_lib_printed_path;
/**
 * The first symbolic link below `from` on the way to `path`, which is inside it, `path` included, or nothing: each part
 * is read with `lstat`, synchronously, so a handler of the process's exit can ask too. It is a check before a use by
 * path, for a folder a tool writes by path itself (Cargo's target, git's own folder, a TMPDIR), where folder handles
 * would contain pdd-kit's writes and none of the tool's; changing the folder between the check and the use needs the
 * right to write in it, which the person's own folder only they have.
 */
function linkBelow(from, path) {
    // Each folder from `from` down to `path`, found by walking up from `path`: no part of the path is cut out by hand.
    const chain = [];
    for (let at = resolve(path); at !== resolve(from); at = dirname(at)) {
        if (dirname(at) === at) {
            throw new Error(`${printedPath(path)} isn't below ${printedPath(from)}, so no link on the way to it could be ruled out.`);
        }
        chain.unshift(at);
    }
    for (const at of chain) {
        let found;
        try {
            found = lstatSync(at);
        }
        catch (error) {
            // Only a part that isn't there ends the walk: nothing below it is there either. Any other failure, such as a
            // folder that can't be read, rules nothing out, and stops the caller.
            if (error.code === "ENOENT")
                return undefined;
            throw error;
        }
        if (found.isSymbolicLink())
            return at;
    }
    return undefined;
}
return { linkBelow };
})();

// backends/new-file-rules.ts
const module_backends_new_file_rules = (() => {
/**
 * How the error of the hard link that gives a new file its name reads (new-file.ts's writeNewFile): the name already
 * taken, a volume that can't make hard links, or anything else, which the caller rethrows as it was. Each answer makes
 * the call fail; none of them writes the file in place instead. `code` is Node's `error.code`, "" when it has none.
 * scripts/image-unpack.mjs reads an unpacked file's link failure by the same six codes.
 */
/**
 * What a failed hard link's error code says: "taken", "unsupported" or "other". EEXIST is a taken name. Six codes are a
 * volume without hard links ("unsupported"): EPERM (Linux's FAT, vfat and exFAT), ENOTSUP and EOPNOTSUPP (macOS's FAT
 * and exFAT, and a Linux filesystem without links), ENOSYS (no link call at all), EXDEV (`path` on another volume than
 * the folder written in first), and EISDIR, which Node reports for Windows' ERROR_INVALID_FUNCTION on FAT and exFAT.
 * Every other code is "other": a permission error (EACCES), a full volume (ENOSPC), a read-only one (EROFS), a code no
 * one knows yet, or none. The caller rethrows those as they were.
 */
function linkFailure(code) {
    // The link rule reads EEXIST as a taken name, six codes as a volume without hard links, and any other code, unknown ones and none included, as an error to rethrow
    //@ ensures \result === "taken" <==> code === "EEXIST"
    //@ ensures \result === "unsupported" <==> (code === "EPERM" || code === "ENOTSUP" || code === "EOPNOTSUPP" || code === "ENOSYS" || code === "EXDEV" || code === "EISDIR")
    //@ ensures \result === "taken" || \result === "unsupported" || \result === "other"
    if (code === "EEXIST")
        return "taken";
    if (code === "EPERM" || code === "ENOTSUP" || code === "EOPNOTSUPP" || code === "ENOSYS" || code === "EXDEV" || code === "EISDIR")
        return "unsupported";
    return "other";
}
return { linkFailure };
})();

// backends/new-file.ts
const module_backends_new_file = (() => {
const { linkFailure } = module_backends_new_file_rules;
/**
 * Writes `data` as a new file named `path`, never through what already has that name. It writes the file first in a
 * folder of its own, made beside `path`, under a name no one can know before, and then gives it its name with a hard
 * link, which makes a new name or fails, never following or replacing what is there. A file made exclusively in its
 * place ("wx") would instead be made, on Windows, where a dangling link of its name leads; and on Windows the folder's
 * mode keeps no other account out, so the name inside it is random too.
 *
 * It fails, with a message that says why without naming the file, when the name is taken, and when `path`'s volume
 * can't make hard links, as FAT can't; it never falls back to writing in place. Once the file has its name, it is the
 * caller's and the call resolves: a failure to remove the folder it wrote in first leaves only that folder behind.
 */
async function writeNewFile(path, data) {
    const folder = join(dirname(path), `.pdd-kit-new-${randomBytes(8).toString("hex")}`);
    // Made exclusively, so the folder is this call's own: a name already taken is never written into, or removed.
    await mkdir(folder, { mode: 0o700 });
    try {
        const staged = join(folder, randomBytes(8).toString("hex"));
        await writeFile(staged, data, { flag: "wx" });
        try {
            await link(staged, path);
        }
        catch (error) {
            // What the link's error says is new-file-rules.ts's rule; every answer fails the call, and none writes in place.
            const code = error.code ?? "";
            const failure = linkFailure(code);
            if (failure === "taken")
                throw new Error("something already has its name");
            if (failure === "unsupported")
                throw new Error(`its volume must support hard links, which pdd-kit makes the file with (${code})`);
            throw error;
        }
    }
    finally {
        // Its own folder only: a failure to remove it never changes whether the file got its name, which is what the call
        // says, and never hides why it didn't.
        await rm(folder, { recursive: true, force: true }).catch(() => undefined);
    }
}
return { writeNewFile };
})();

// backends/lemmascript/lean-modules.ts
const module_backends_lemmascript_lean_modules = (() => {
/**
 * lsc's module-name directive as lsc reads it: the first `//@ lean-module <name>` anywhere in a file's text, a string's
 * or a clause's included (tools/src/lsc.ts, `leanModuleDirective`).
 */
const leanModuleDirective = /\/\/@ lean-module ([A-Za-z0-9_.-]+)/;
/**
 * The Lean files of the TypeScript file `file`, whose text is `text`, as lsc names them: beside the file, after its
 * `//@ lean-module <name>` when it has one, else after the file's own name without a final `.ts` (lsc's
 * `path.basename(file, ".ts")`, so `x.mts` keeps its extension). The one place pdd-kit names a
 * unit's Lean modules; the shell steps' `lean_base` (index.ts) is its twin.
 */
function leanBase(file, text) {
    const named = leanModuleDirective.exec(text)?.[1];
    return { dir: dirname(file), name: named ?? basename(file, ".ts") };
}
/** One of the Lean files lsc writes, or a person writes, for a TypeScript file, as lsc joins its name: `.` and `..` stay names in its folder. */
const leanFile = (base, part) => join(base.dir, `${base.name}.${part}.lean`);
/** The Lean module of one of those files, as Lean names it. */
const leanModule = (base, part) => `«${base.name}.${part}»`;
return { leanModuleDirective, leanBase, leanFile, leanModule };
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
/**
 * The SHA-256 of lsc-lock.json, npm's lockfile for the pinned lemmascript package and every package it pulls in, each with
 * its integrity hash: pdd-kit installs lsc with `npm ci` from it, so the whole tree is the reviewed one, and a changed
 * dependency is a changed pin.
 */
const lscLock = { sha256: "433bb60d0d3aa58e1fef08fc820f450a535f4c3d518973a58a7165668aaa4ce1" };
return { lscPin, lscTsMorph, lscLock };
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
const { lscLock, lscPin } = module_backends_lemmascript_pins;
const { printedPath } = module_workflows_lib_printed_path;
/** The folder pdd-kit installs the pinned lemmascript package in, as it lays out each tool: `lemmascript/<version>` in its tools folder. */
const lscHome = (env = process.env) => join(toolsHome(env), "lemmascript", lscPin.version);
/**
 * The most bytes pdd-kit reads of a lockfile: many times the pinned one's, CRLF line ends included, so a lockfile larger
 * than this isn't the pinned one, and a reader never reads to the end of a file that doesn't end.
 */
const lscLockLimit = 4 * 1024 * 1024;
/**
 * The bytes of the lockfile at `path`, read as `lscLockReader` does: opened without blocking, and only when it is a
 * regular file of at most `lscLockLimit` bytes; otherwise why not.
 */
function readLockfile(path) {
    let descriptor;
    try {
        descriptor = openSync(path, constants.O_RDONLY | (constants.O_NONBLOCK ?? 0));
    }
    catch (error) {
        return error.code === "ENOENT" ? "missing" : "unread";
    }
    try {
        const stat = fstatSync(descriptor);
        if (!stat.isFile() || stat.size > lscLockLimit)
            return "unread";
        const bytes = Buffer.alloc(stat.size);
        let read = 0;
        for (let count = 1; read < bytes.length && count > 0; read += count)
            count = readSync(descriptor, bytes, read, bytes.length - read, read);
        return bytes.subarray(0, read);
    }
    catch {
        return "unread";
    }
    finally {
        closeSync(descriptor);
    }
}
/** `readLockfile` as JavaScript for `node -e` scripts: `readLock(path)` gives the bytes, "missing" or "unread". */
const lscLockReader = [
    "const readLock = path => {",
    '  const fs = require("node:fs");',
    "  let fd;",
    '  try { fd = fs.openSync(path, fs.constants.O_RDONLY | (fs.constants.O_NONBLOCK ?? 0)); } catch (error) { return error.code === "ENOENT" ? "missing" : "unread"; }',
    "  try {",
    "    const stat = fs.fstatSync(fd);",
    `    if (!stat.isFile() || stat.size > ${lscLockLimit}) return "unread";`,
    "    const bytes = Buffer.alloc(stat.size);",
    "    let read = 0;",
    "    for (let count = 1; read < bytes.length && count > 0; read += count) count = fs.readSync(fd, bytes, read, bytes.length - read, read);",
    "    return bytes.subarray(0, read);",
    '  } catch { return "unread"; } finally { fs.closeSync(fd); }',
    "};",
].join("\n");
/** Why lemmascript `version` in `folder` can't be run, as `lscPackage` and `lscPackageScript` both say it. */
const lscMissing = (version, folder, why) => `lemmascript ${version} isn't installed as PDD Kit installs it in ${printedPath(folder)}: ${why}. Install it there with the command PDD Kit's LemmaScript knowledge prints`;
/** Whether `path` is below `folder`, both real paths, by the folder rule (`leavesFolder`): never the folder itself. */
function inside(folder, path) {
    const rel = relative(folder, path);
    return rel !== "" && !leavesFolder(rel);
}
/**
 * The lemmascript package at `version` that pdd-kit installed in `given`, spelled as Node.js resolves it: its `lsc` entry (`entry`), the folder of its
 * compiled pipeline (`dist`), and the ts-morph file its entry loads (`morph`). Links are followed, and each must stay
 * where it belongs: the package inside `folder`, its entry a file inside the package, ts-morph inside `folder`, where npm
 * installs the package's own dependencies; and the folder's package-lock.json the lockfile pdd-kit pins (`lscLock`), so
 * every package lsc loads is the reviewed one. Anything else throws, saying what is wrong where; a folder that is there
 * but isn't the pinned package is never passed over for another lsc.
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
    const bytes = readLockfile(join(home, "package-lock.json"));
    if (bytes === "missing")
        stop("its package-lock.json isn't there, so what it pulls in wasn't installed from the lockfile PDD Kit pins");
    if (bytes === "unread")
        stop(`its package-lock.json isn't a file of at most ${lscLockLimit} bytes it can read, so what it pulls in wasn't installed from the lockfile PDD Kit pins`);
    const lock = createHash("sha256").update(bytes).digest("hex");
    if (lock !== lscLock.sha256)
        stop(`its package-lock.json has SHA-256 ${lock}, not ${lscLock.sha256}, the lockfile PDD Kit pins, so what it pulls in may be other packages`);
    return { entry, dist: dirname(entry), morph };
}
/**
 * `lscHome` as a JavaScript expression for `node -e`, for the shell lines of the commands pdd-kit prints: the folder from
 * PDD_KIT_TOOLS_HOME, trimmed, else ~/.pdd-kit/tools, as tools-home.ts reads it, resolved as Node.js does. A test holds
 * it to `lscHome`.
 */
const lscHomeSource = `require("node:path").resolve((process.env.PDD_KIT_TOOLS_HOME ?? "").trim() || require("node:path").join(require("node:os").homedir(), ".pdd-kit", "tools"), "lemmascript", ${JSON.stringify(lscPin.version)})`;
/**
 * `lscPackage` as a script for `node -e <script>`, on the pinned version in the folder the JavaScript expression
 * `folderSource` gives, for scripts that run without pdd-kit: it makes the same checks, prints the entry on success, and
 * on failure prints the same message to standard error and exits 1. A test holds the two to the same verdicts and words.
 */
const lscPackageCheck = (folderSource) => [
    'const { createHash } = require("node:crypto");',
    'const { readFileSync, realpathSync, statSync } = require("node:fs");',
    'const { createRequire } = require("node:module");',
    'const { isAbsolute, join, relative, resolve } = require("node:path");',
    `const version = ${JSON.stringify(lscPin.version)};`,
    `const folder = ${folderSource};`,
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
    lscLockReader,
    'const bytes = readLock(join(home, "package-lock.json"));',
    'if (bytes === "missing") stop("its package-lock.json isn\'t there, so what it pulls in wasn\'t installed from the lockfile PDD Kit pins");',
    `if (bytes === "unread") stop("its package-lock.json isn't a file of at most ${lscLockLimit} bytes it can read, so what it pulls in wasn't installed from the lockfile PDD Kit pins");`,
    'const lock = createHash("sha256").update(bytes).digest("hex");',
    `if (lock !== ${JSON.stringify(lscLock.sha256)}) stop("its package-lock.json has SHA-256 " + lock + ", not ${lscLock.sha256}, the lockfile PDD Kit pins, so what it pulls in may be other packages");`,
    "process.stdout.write(entry);",
].join("\n");
/** `lscPackageCheck` on `lscHome`'s folder (`lscHomeSource`), for the shell lines of the commands pdd-kit prints. */
const lscPackageScript = lscPackageCheck(lscHomeSource);
return { lscHome, lscLockLimit, readLockfile, lscLockReader, lscPackage, lscHomeSource, lscPackageCheck, lscPackageScript };
})();

// backends/lemmascript/trust.ts
const module_backends_lemmascript_trust = (() => {
/**
 * LemmaScript's trust gate, which the prove command runs through `pdd-kit tool lemmascript trust` and CI through the
 * committed trust gate: what the proofs of a set of TypeScript files assume is what `lsc` and Lean say they assume, and
 * each assumption carries its own `// TRUSTED: <why>` comment. For each file it reads `lsc extract` (the functions lsc
 * takes into its model and the externs it assumes) and Lean's audit of its modules (PddKitAudit.lean, which replays
 * every constant through the kernel), after `lake build` of them in their Lake package, and fails on
 *
 * - a build that fails or reports a declaration that uses sorry: the audit reads each module's .olean as the last build
 *   left it, never its source, so a proof edited since would be audited as it was;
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
 * The account is a ledger's (src/trust/ledger.ts): each file is a source; each function lsc extracts, each refuted SPOT
 * and Lean's audit of each file's modules is an obligation (`lemmascriptObligations`), whose evidence is Lean's own
 * output; each finding above is a refusal, and a file that can't be read, or that lsc can't extract, is incomplete. So
 * only the ledger's verdict says the account holds.
 *
 * It imports only Node's own modules and pdd-kit modules that do, since the committed trust gate carries it.
 */
const { parseLeanAudit } = module_backends_lean_kit_audit_records;
const { isAllowedAxiom, isNativeAxiom, passesGate } = module_backends_lean_kit_audit_rules;
const { legacyRoot } = module_backends_layout;
const { blockTop, matchTrusted, readSourceText, writtenText } = module_backends_trust_kit_sites;
const { pinnedLeanEnvironment } = module_backends_lean_kit_elan;
const { readLeanCommands } = module_readers_lean_commands;
const { commandProgram, notOnPath, resolveProgram, spawnProgram } = module_program_launch;
const { leavesFolder } = module_leaves_folder;
const { TrustLedger } = module_trust_ledger;
const { realPathAsStored, shownPath } = module_workflows_lib_repository_paths;
const { linkBelow } = module_backends_link_walk;
const { writeNewFile } = module_backends_new_file;
const { leanBase, leanFile, leanModule } = module_backends_lemmascript_lean_modules;
const { lscHome, lscPackage } = module_backends_lemmascript_lsc_package;
const { lscPin } = module_backends_lemmascript_pins;
const { printedTail } = module_workflows_lib_printed_path;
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
    const contracts = new Map();
    for (const entry of report.functions) {
        if (typeof entry?.name !== "string")
            return "a function in its report has no name";
        functions.push(entry.name);
        contracts.set(entry.name, { requires: strings(entry.requires) ? entry.requires : [], ensures: strings(entry.ensures) ? entry.ensures : [] });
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
    return { functions, signatures, typed, contracts, externs, types };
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
/** lsc's spec numbers, a bigint's first (tools/src/specparser.ts), read whole as lsc reads them, so no name hides in one. */
const specNumbers = [
    /^(?:(?:0[xX][0-9a-fA-F](?:_?[0-9a-fA-F])*)|(?:0[bB][01](?:_?[01])*)|(?:0[oO][0-7](?:_?[0-7])*)|(?:[0-9](?:_?[0-9])*))n/,
    /^(?:(?:0[xX][0-9a-fA-F](?:_?[0-9a-fA-F])*)|(?:0[bB][01](?:_?[01])*)|(?:0[oO][0-7](?:_?[0-7])*)|(?:(?:[0-9](?:_?[0-9])*)(?:\.(?:[0-9](?:_?[0-9])*)?)?|\.(?:[0-9](?:_?[0-9])*))(?:[eE][+-]?(?:[0-9](?:_?[0-9])*))?)/,
];
const specOperators = ["<==>", "==>", "===", "!==", "==", "!=", ">=", "<=", "&&", "||"];
/** The types lsc's spec reads as its own, whatever a module declares (tools/src/spec-type-parser.ts), which a quantifier's variable may take. */
const specBuiltinTypes = new Set(["number", "int", "bigint", "nat", "real", "boolean", "string"]);
/**
 * The names an imported function's //@ clause mentions beyond its parameters, as lsc's spec language reads the clause
 * (tools/src/specparser.ts). lsc copies the clause's text into the importing file's Lean and resolves each name there,
 * against that file's own functions, types and imports (tools/src/resolve.ts, resolveModule), so a name the definition's
 * file resolves to one declaration may name another here, or none. A parameter, `\result`, a literal, a field or method
 * after `.`, a record key, and a quantifier's variable and its built-in type are the clause's own; anything else, `new`
 * included, is a name. A call `x.m(…)`, however its parts are grouped, is kept apart in `calls`, with `x` as its
 * receiver when `x` is free: lsc looks a call of that shape up as an extern named `x.m` before it reads `x`
 * (tools/src/resolve.ts, resolveExpr's extern dispatch). A type a quantifier names, other than a built-in one, is kept
 * apart in `types`, since lsc reads it among the file's types, not its values. Undefined for text lsc's spec language
 * doesn't hold, which lsc refuses too.
 */
function clauseNames(clause, params) {
    const tokens = [];
    for (let i = 0; i < clause.length;) {
        const rest = clause.slice(i);
        const space = /^\s+/.exec(rest);
        if (space) {
            i += space[0].length;
            continue;
        }
        if (rest.startsWith("\\result")) {
            tokens.push({ type: "literal", value: "\\result" });
            i += 7;
            continue;
        }
        if (rest[0] === "\"" || rest[0] === "'") {
            let end = 1;
            while (end < rest.length && rest[end] !== rest[0])
                end += rest[end] === "\\" ? 2 : 1;
            tokens.push({ type: "literal", value: "string" });
            i += end + 1;
            continue;
        }
        if (/^(?:[0-9]|\.[0-9])/.test(rest)) {
            const number = specNumbers[0].exec(rest) ?? specNumbers[1].exec(rest);
            if (number === null)
                return undefined;
            tokens.push({ type: "literal", value: number[0] });
            i += number[0].length;
            continue;
        }
        const word = /^[a-zA-Z_][a-zA-Z_0-9]*/.exec(rest);
        if (word) {
            tokens.push({ type: "ident", value: word[0] });
            i += word[0].length;
            continue;
        }
        const operator = rest.slice(0, 3) === "..." ? "..." : specOperators.find(op => rest.startsWith(op)) ?? ("+-*/%><!?".includes(rest[0]) ? rest[0] : undefined);
        if (operator !== undefined) {
            tokens.push({ type: operator === "..." ? "punc" : "op", value: operator });
            i += operator.length;
            continue;
        }
        if (!"()[],:.{}".includes(rest[0]))
            return undefined;
        tokens.push({ type: "punc", value: rest[0] });
        i += 1;
    }
    const other = { kind: "other" };
    const own = new Set(params);
    const names = new Set();
    const types = new Set();
    const calls = new Map();
    let bound = new Set();
    let pos = 0;
    const peek = () => tokens[pos];
    const match = (type, value) => {
        const token = tokens[pos];
        if (token?.type !== type || token.value !== value)
            return false;
        pos++;
        return true;
    };
    const expect = (type, value) => {
        const token = tokens[pos++];
        if (token?.type !== type || (value !== undefined && token.value !== value))
            throw new Error("unread");
        return token.value;
    };
    /** A name a node reads: a free one is the clause's to tie, unless lsc dispatches it as a qualified call's receiver. */
    const use = (node) => {
        if (node.kind === "var" && node.free)
            names.add(node.name);
        if (node.kind === "field")
            use(node.obj);
        return other;
    };
    const iff = () => {
        const left = implies();
        if (!match("op", "<==>"))
            return left;
        use(left);
        return use(iff());
    };
    const implies = () => {
        const left = ternary();
        if (!match("op", "==>"))
            return left;
        use(left);
        return use(implies());
    };
    const ternary = () => {
        const condition = or();
        if (!match("op", "?"))
            return condition;
        use(condition);
        use(iff());
        expect("punc", ":");
        return use(iff());
    };
    const chain = (next, operators, once = false) => {
        let left = next();
        while (operators(peek())) {
            pos++;
            use(left);
            left = use(next());
            if (once)
                break;
        }
        return left;
    };
    const or = () => chain(and, token => token?.type === "op" && token.value === "||");
    const and = () => chain(cmp, token => token?.type === "op" && token.value === "&&");
    const cmp = () => chain(add, token => (token?.type === "ident" && token.value === "in") || (token?.type === "op" && ["===", "!==", "==", "!=", ">=", "<=", ">", "<"].includes(token.value)), true);
    const add = () => chain(mul, token => token?.type === "op" && (token.value === "+" || token.value === "-"));
    const mul = () => chain(unary, token => token?.type === "op" && ["*", "/", "%"].includes(token.value));
    const unary = () => {
        if (match("op", "!"))
            return use(unary());
        const before = tokens[pos - 1];
        if (peek()?.type === "op" && peek().value === "-" && (before === undefined || before.type === "op" || (before.type === "punc" && before.value !== ")"))) {
            pos++;
            return use(unary());
        }
        return postfix();
    };
    const postfix = () => {
        let node = atom();
        for (;;) {
            if (match("punc", ".")) {
                if (node.kind === "field")
                    use(node.obj);
                node = { kind: "field", obj: node.kind === "field" ? other : node, field: expect("ident") };
            }
            else if (match("punc", "[")) {
                use(node);
                use(iff());
                expect("punc", "]");
                node = other;
            }
            else if (match("punc", "(")) {
                // lsc looks `x.m(…)` up as an extern named x.m before it reads x (resolve.ts, resolveExpr's extern dispatch).
                // One spelling may be read with its receiver free in one place and bound in another: a free one is kept.
                if (node.kind === "field" && node.obj.kind === "var")
                    calls.set(`${node.obj.name}.${node.field}`, (node.obj.free ? node.obj.name : undefined) ?? calls.get(`${node.obj.name}.${node.field}`));
                else
                    use(node);
                if (!match("punc", ")")) {
                    use(iff());
                    while (match("punc", ","))
                        use(iff());
                    expect("punc", ")");
                }
                node = other;
            }
            else
                break;
        }
        return node;
    };
    const atom = () => {
        const token = peek();
        if (token === undefined)
            throw new Error("unread");
        if (token.type === "literal") {
            pos++;
            return other;
        }
        if (token.type === "ident") {
            pos++;
            if (token.value === "true" || token.value === "false")
                return other;
            if (token.value === "null")
                return { kind: "var", name: "null", free: false };
            if (token.value === "new") {
                // new Set<T>() or new Map<K, V>(): its types are read in this file, so the clause names `new`.
                names.add("new");
                expect("ident");
                if (match("op", "<"))
                    for (let depth = 1; depth > 0;) {
                        const next = tokens[pos++];
                        if (next === undefined)
                            throw new Error("unread");
                        if (next.value === "<")
                            depth++;
                        else if (next.value === ">")
                            depth--;
                    }
                expect("punc", "(");
                expect("punc", ")");
                return other;
            }
            if (token.value === "forall" || token.value === "exists") {
                // forall(k, P) or forall(k: T, P): k is P's own, and T a type lsc reads in this file unless it is built in.
                expect("punc", "(");
                const binder = expect("ident");
                if (match("punc", ":")) {
                    const type = expect("ident");
                    if (!specBuiltinTypes.has(type))
                        types.add(type);
                }
                expect("punc", ",");
                const outer = bound;
                bound = new Set([...outer, binder]);
                use(iff());
                bound = outer;
                expect("punc", ")");
                return other;
            }
            return { kind: "var", name: token.value, free: !own.has(token.value) && !bound.has(token.value) };
        }
        if (match("punc", "(")) {
            const inner = iff();
            expect("punc", ")");
            return inner;
        }
        if (match("punc", "[")) {
            if (!match("punc", "]")) {
                use(iff());
                while (match("punc", ","))
                    use(iff());
                expect("punc", "]");
            }
            return other;
        }
        if (match("punc", "{")) {
            if (match("punc", "}"))
                return other;
            const entry = () => {
                if (match("punc", "...")) {
                    use(iff());
                    return;
                }
                const key = expect("ident");
                if (match("punc", ":"))
                    use(iff());
                else
                    use({ kind: "var", name: key, free: !own.has(key) && !bound.has(key) });
            };
            entry();
            while (match("punc", ",")) {
                if (peek()?.type === "punc" && peek().value === "}")
                    break;
                entry();
            }
            expect("punc", "}");
            return other;
        }
        throw new Error("unread");
    };
    try {
        use(iff());
    }
    catch {
        return undefined;
    }
    if (pos < tokens.length)
        return undefined;
    return { names: [...names], types: [...types], calls: [...calls].map(([name, receiver]) => ({ name, ...receiver === undefined ? {} : { receiver } })) };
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
/**
 * The value bindings a file's import declarations make, as TypeScript parses them: each local name, what it imports, from
 * where, and the declaration's line. An `import x = require("m")` binds the whole module, as `import * as x` does.
 */
function importBindings(ts, file, text) {
    const tree = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, scriptKind(ts, file));
    const found = [];
    const kind = ts.SyntaxKind;
    ts.forEachChild(tree, statement => {
        if (statement.kind === kind.ImportEqualsDeclaration) {
            const reference = statement.moduleReference;
            const name = statement.name;
            if (statement.isTypeOnly !== true && reference?.kind === kind.ExternalModuleReference && typeof reference.expression?.text === "string" && typeof name?.text === "string") {
                found.push({ local: name.text, imported: "*", specifier: reference.expression.text, line: tree.getLineAndCharacterOfPosition(statement.getStart()).line + 1 });
            }
            return;
        }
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
 * The Lean modules beside the TypeScript file `file`, whose text is `text`, by name: each of its `.types`, `.def`, `.spec`
 * and `.proof` files there is, named as lsc names them (see `leanBase`).
 */
async function leanModules(file, text) {
    const base = leanBase(file, text);
    const modules = [];
    for (const part of leanParts)
        if (await readFile(leanFile(base, part)).then(() => true, () => false))
            modules.push(leanModule(base, part));
    return modules;
}
/**
 * Each file's proof, built, or the line refusing it. Lean's audit reads a module's .olean as the last build left it,
 * never its source, so each file's Lake package and modules are found once, each package's modules are built with one
 * `lake build` of them all, and a file's proof is credited only when that build exited 0 and reported no declaration
 * that uses sorry (Lake replays the warnings of modules it doesn't rebuild). The audit then reads exactly those modules,
 * in that package, with that Lean. The files are taken not to change while the gate runs.
 */
async function buildProofs(files, texts, root, run, env, show) {
    const proofs = new Map();
    const packages = new Map();
    for (const file of files) {
        const pkg = await lakePackage(file, root);
        if (pkg === undefined) {
            proofs.set(file, { problem: `PROBLEM    ${show(file)} has no Lake package (no lakefile beside its package.json), so Lean's audit can't read its proof` });
            continue;
        }
        if (!packages.has(pkg)) {
            const lean = await pinnedLeanEnvironment(pkg, env);
            packages.set(pkg, "problem" in lean ? { problem: lean.problem } : { lean, files: [] });
        }
        const plan = packages.get(pkg);
        if ("problem" in plan)
            proofs.set(file, { problem: `PROBLEM    Lean's audit of ${show(file)} didn't run: ${plan.problem}` });
        else
            plan.files.push({ file, modules: await leanModules(file, texts.get(file) ?? "") });
    }
    for (const [pkg, plan] of packages) {
        if ("problem" in plan)
            continue;
        const modules = [...new Set(plan.files.flatMap(entry => entry.modules))];
        let why;
        if (modules.length) {
            const build = await run([plan.lean.lake, "build", ...modules.map(name => `+${name}`)], pkg, plan.lean.env);
            const output = `${build.stdout}\n${build.stderr}`;
            const error = output.split("\n").find(line => /^error\b/.test(line.trim()));
            if (build.code !== 0)
                why = `exited ${build.code ?? "without starting"}: ${error === undefined ? tail(build) : shown(error.trim())}`;
            else if (/declaration uses .?sorry/.test(output))
                why = "reports a declaration that uses sorry";
        }
        for (const { file, modules: built } of plan.files) {
            proofs.set(file, why === undefined ? { pkg, lean: plan.lean, modules: built }
                : { problem: `PROBLEM    Lean's audit of ${show(file)} didn't run: lake build of its Lake package's modules ${why}, and the audit would read the .olean files an earlier build left` });
        }
    }
    return proofs;
}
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
/** What one function, refuted SPOT or file's audit is called in the ledger: a name holds no space, so the key reads back whole. */
const proofKey = (name, file) => `${name} in ${file}`;
/**
 * The obligations of each file the account read whole (`extracted`), each named for the file as the account shows it:
 * a `proof` of each function lsc extracts, a `refuted` of each refuted SPOT, by its function's name, and the file's own
 * `audit`, Lean's audit of its modules read whole, which every file has, so no file it read goes unchecked. The lines
 * of a file the account wasn't given come back to print.
 */
function lemmascriptObligations(ledger, lines, read) {
    for (const file of read.files) {
        const report = read.extracted.get(file);
        if (report === undefined)
            continue;
        const source = read.show(file);
        const asked = [
            ...report.functions.map(name => ({ kind: "proof", key: proofKey(name, source) })),
            ...[...new Set((read.refutes.get(file) ?? []).map(refute => refute.name))].map(name => ({ kind: "refuted", key: proofKey(name, source) })),
            { kind: "audit", key: source },
        ];
        for (const { kind, key } of asked) {
            const unknown = ledger.obligation(source, kind, key, source);
            if (unknown !== undefined)
                lines.push(unknown);
        }
    }
}
/**
 * `file` named in the folder it really is in, spelled from `root`, when that folder is inside the project; else `file` as
 * it is. lsc reads a file in its tsconfig.json's project only by the path that project lists it at, so a file named
 * through a link to a folder inside the project is read as created, and the trust gate's account and mutate's check
 * step are the same however its folder is named. The file's own name stays the one it was given, a link or not, so a
 * file that isn't a test stays one; a folder whose real path is outside the project keeps its name, so no link leads the
 * check out of the project.
 */
function inRealFolder(root, file) {
    const real = (path) => {
        try {
            return realPathAsStored(path);
        }
        catch {
            return resolve(path);
        }
    };
    const inside = relative(real(root), real(dirname(file)));
    return leavesFolder(inside) ? file : join(root, inside, basename(file));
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
    // Each file by the one name it was given. Two names of one file (through a link, in another case, by an 8.3 name) are
    // refused, never read as one: each name is a module of its own, which may be a test where the other isn't, or read its
    // imports from elsewhere.
    const named = new Map();
    const twice = [];
    for (const file of options.files.map(file => resolve(file))) {
        const first = named.get(identity(file));
        if (first === undefined)
            named.set(identity(file), file);
        else if (first !== file)
            twice.push([first, file]);
    }
    // Then each is read, and the tools run on it and its scratch copy is written beside it, in the folder it really is in.
    for (const [at, file] of named)
        named.set(at, inRealFolder(root, file));
    const files = [...named.values()].sort((a, b) => show(a) < show(b) ? -1 : show(a) > show(b) ? 1 : 0);
    /** The name this gate reads the file at `path` by, when it is one of the files it checks, however `path` names it. */
    const checked = (path) => named.get(identity(path));
    const lines = [];
    const ledger = new TrustLedger();
    for (const file of files)
        ledger.source(show(file));
    const fail = (line) => { lines.push(ledger.refusal(line)); };
    for (const [first, second] of twice)
        fail(`PROBLEM    ${show(first)} is named twice, as ${first} and ${second}: name each file once, since each name is read as a module of its own`);
    const env = { ...process.env, LSC_RUN_LOG: "false" };
    const extracted = new Map();
    const sources = new Map();
    const sites = [];
    /** The imports that carry an imported function's assumption already, by file, line, extern and contract. */
    const carried = new Set();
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
    /**
     * The TypeScript program lsc reads `file` in, as its SourceProjects loads one: the project of the nearest tsconfig.json,
     * shared by the files it holds; a project of its own for a file that config doesn't hold (its files and that file); and
     * for a file with no tsconfig.json, a project of its own with lsc's default options. Only the shared projects are kept
     * for other files, so no file's globals or augmentations reach another's.
     */
    const configured = new Map();
    /** Each folder's nearest tsconfig.json, and each one's files and options as TypeScript parses it, read once a run. */
    const nearestConfig = new Map();
    const parsedConfigs = new Map();
    const projectConfig = (ts, file) => {
        const folder = dirname(file);
        if (!nearestConfig.has(folder))
            nearestConfig.set(folder, ts.findConfigFile(folder, path => ts.sys.fileExists(path)));
        const config = nearestConfig.get(folder);
        if (config === undefined)
            return undefined;
        let parsed = parsedConfigs.get(config);
        if (parsed === undefined) {
            const read = ts.parseJsonConfigFileContent(ts.readConfigFile(config, path => ts.sys.readFile(path)).config, ts.sys, dirname(config));
            const fileNames = read.fileNames ?? [];
            parsed = { fileNames, held: new Set(fileNames.map(name => resolve(name))), options: read.options };
            parsedConfigs.set(config, parsed);
        }
        return { config, ...parsed };
    };
    /**
     * The project lsc reads `file` in when it shares one: the nearest tsconfig.json, when that config holds the file. A
     * file it doesn't hold, or with no tsconfig.json, gets a project of its own from lsc, with its own ambient
     * declarations and augmentations, so it shares none (undefined). Two files in one shared project see the same
     * declarations; what an extern's contract names is read apart, since lsc resolves it in the caller's own Lean.
     */
    const sharedProject = (ts, file) => {
        const project = projectConfig(ts, file);
        return project?.held.has(resolve(file)) ? resolve(project.config) : undefined;
    };
    const programFor = (ts, file) => {
        const project = projectConfig(ts, file);
        if (project === undefined)
            return ts.createProgram({ rootNames: [file], options: { strict: true, target: ts.ScriptTarget.ESNext, lib: ["lib.esnext.d.ts"] } });
        if (!project.held.has(resolve(file)))
            return ts.createProgram({ rootNames: [...project.fileNames, file], options: project.options });
        let program = configured.get(project.config);
        if (program === undefined) {
            program = ts.createProgram({ rootNames: project.fileNames, options: project.options });
            configured.set(project.config, program);
        }
        return program;
    };
    /**
     * The declarations lsc's Lean for `file` may take each extern from, keyed by the extern's name, as lsc's extract finds
     * them: a call whose callee (a name, or `a.b`) TypeScript resolves, through any import, re-export or
     * `import x = require(…)`, to a function declared in another file (not a declaration file) is an extern named by the
     * callee's text, and the calls in that function's body are read the same way from its file, however deep. lsc keeps
     * the first declaration it meets for a name, so a name two declarations reach can't be tied to one. Every call in
     * `file` is read, not only those in its functions' bodies, so a name is refused rather than tied wrong. Each entry
     * holds the declaration's file, its place there and its name, whether it is a function of that file's top level (the only kind lsc proves
     * under its name: a method of the same name is another declaration), the file of the call that reached it, and the
     * line of the import the call's first name is bound by there, when it is bound by one.
     */
    const externDeclarations = new Map();
    const declarationsOf = (ts, file) => {
        let found = externDeclarations.get(file);
        if (found !== undefined)
            return found;
        found = new Map();
        externDeclarations.set(file, found);
        const program = programFor(ts, file);
        const checker = program.getTypeChecker();
        const kind = ts.SyntaxKind;
        const read = new Set();
        const calls = (node, site) => {
            if (node.kind === kind.CallExpression) {
                const callee = node.expression;
                if (callee.kind === kind.Identifier || callee.kind === kind.PropertyAccessExpression)
                    register(callee, site);
            }
            ts.forEachChild(node, child => calls(child, site));
        };
        const register = (callee, site) => {
            const at = callee.kind === kind.PropertyAccessExpression ? callee.name : callee;
            // The binding the call's first name resolves to at the call: an import there (a named or default import, a
            // namespace import, `import x = require(…)`), whose line carries the assumption's TRUSTED comment.
            let head = callee;
            while (head.kind === kind.PropertyAccessExpression)
                head = head.expression;
            const bound = head.kind === kind.Identifier ? checker.getSymbolAtLocation(head) : undefined;
            const binding = bound !== undefined && (bound.flags & ts.SymbolFlags.Alias) !== 0 ? bound.declarations?.[0] : undefined;
            let statement = binding;
            while (statement !== undefined && statement.kind !== kind.ImportDeclaration && statement.kind !== kind.ImportEqualsDeclaration)
                statement = statement.parent;
            const importLine = statement !== undefined && resolve(binding.getSourceFile().fileName) === site
                ? binding.getSourceFile().getLineAndCharacterOfPosition(statement.getStart()).line + 1 : undefined;
            let symbol = checker.getSymbolAtLocation(at);
            if (symbol !== undefined && (symbol.flags & ts.SymbolFlags.Alias) !== 0)
                symbol = checker.getAliasedSymbol(symbol);
            const declarations = symbol?.declarations ?? [];
            if (declarations.length === 0 || declarations.some(declaration => resolve(declaration.getSourceFile().fileName) === site))
                return;
            const external = declarations[0];
            const from = resolve(external.getSourceFile().fileName);
            if (from.endsWith(".d.ts"))
                return;
            const text = (node) => String(node.getText());
            const qualified = callee.kind === kind.PropertyAccessExpression ? `${text(callee.expression)}.${callee.name.text}` : text(callee);
            const named = external.name;
            const holder = (external.kind === kind.VariableDeclaration ? external.parent.parent.parent : external.parent);
            const topLevel = (external.kind === kind.FunctionDeclaration || external.kind === kind.VariableDeclaration) && holder?.kind === kind.SourceFile;
            const entries = found.get(qualified) ?? [];
            // The declaration is the one at its place in its file: two of one name in a file (methods of two classes) are two.
            const place = external.getStart();
            if (!entries.some(entry => entry.file === from && entry.at === place && entry.site === site && entry.importLine === importLine))
                entries.push({ file: from, at: place, name: named?.text ?? "", topLevel, site, ...importLine === undefined ? {} : { importLine } });
            found.set(qualified, entries);
            if (read.has(external))
                return;
            read.add(external);
            const body = (external.body ?? external.initializer?.body);
            if (body !== undefined)
                calls(body, from);
        };
        const own = program.getSourceFile(file);
        if (own !== undefined)
            calls(own, resolve(file));
        return found;
    };
    /**
     * Where the extern named `qualified` in `file`'s Lean comes from (`declarationsOf`): the one declaration every call
     * of that name reaches, or undefined when none does or two do. Its anchor, where a TRUSTED comment may carry the
     * assumption, is the import the call's first name is bound by at a call that reaches it, in `file` itself or in another
     * file this gate checks, never in a file it doesn't, whose comments it doesn't read. It has none when any call of the
     * name is bound by something else there (a parameter, a local), which no import's comment speaks for.
     */
    const provenanceOf = (ts, file, qualified) => {
        const entries = declarationsOf(ts, file).get(qualified) ?? [];
        if (entries.length === 0 || !entries.every(entry => entry.file === entries[0].file && entry.at === entries[0].at))
            return undefined;
        const own = resolve(file);
        const ordered = [...entries].sort((a, b) => (a.site === own ? -1 : b.site === own ? 1 : 0));
        const declaration = { from: entries[0].file, at: entries[0].at, name: entries[0].name, topLevel: entries[0].topLevel };
        if (entries.some(entry => entry.importLine === undefined))
            return { ...declaration, via: ordered[0].site };
        for (const entry of ordered) {
            const named = entry.site === own ? file : checked(entry.site) === entry.site ? entry.site : undefined;
            const source = named === undefined ? undefined : sources.get(named);
            if (source !== undefined && entry.importLine !== undefined)
                return { ...declaration, via: named, anchor: { line: entry.importLine, source } };
        }
        return { ...declaration, via: ordered[0].site };
    };
    /**
     * The declaration `name` names at `file`'s top level, through any import, as TypeScript resolves it there: where a
     * contract on one of the file's top-level functions takes the name from. Undefined when the name names nothing there.
     */
    const topLevelDeclaration = (ts, file, name) => {
        const program = programFor(ts, file);
        const own = program.getSourceFile(file);
        if (own === undefined)
            return undefined;
        const checker = program.getTypeChecker();
        let symbol = checker.getSymbolsInScope(own, ts.SymbolFlags.Value | ts.SymbolFlags.Alias).find(candidate => candidate.name === name);
        if (symbol !== undefined && (symbol.flags & ts.SymbolFlags.Alias) !== 0)
            symbol = checker.getAliasedSymbol(symbol);
        const declaration = symbol?.declarations?.[0];
        return declaration === undefined ? undefined : { from: resolve(declaration.getSourceFile().fileName), at: declaration.getStart() };
    };
    for (const file of files) {
        const text = await readFile(file, "utf8").catch(() => undefined);
        if (text === undefined) {
            lines.push(ledger.incomplete(`PROBLEM    ${show(file)} can't be read`));
            continue;
        }
        sources.set(file, readSourceText(file, text, "typescript"));
        if (lsc === undefined)
            continue;
        const result = await run([process.execPath, lsc, "extract", file], root, env);
        const report = result.code === 0 ? readExtract(result.stdout) : `it exited ${result.code ?? "without starting"}: ${printedTail((result.stderr || result.stdout).trim().split("\n").slice(-3).join(" "))}`;
        if (typeof report === "string") {
            lines.push(ledger.incomplete(`PROBLEM    lsc extract ${show(file)} failed, so nothing it assumes or proves can be read: ${report}`));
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
        // //@ skip: never, but on a refuted SPOT.
        const skipped = skipsOf(file, source);
        for (const other of skipped.others)
            fail(`SKIP       ${show(file)}:${other.line}  //@ skip leaves ${other.name ?? "a statement"} out of what lsc verifies, whatever comment it has: verify it instead (only a refuted SPOT, a whole function of a *.test.ts marked // pdd_refute: <name>, may carry it)`);
        if (skipped.refutes.length)
            refutes.set(file, skipped.refutes);
        // //@ verify: lsc then extracts only the functions that carry it, so the rest would pass unproved.
        if (source.lines.some(line => directive("verify").test(line))) {
            // The copy goes beside the file, where lsc reads the file's imports and settings from, under a name no one can know
            // before. writeNewFile makes it a new file, never written through what has its name, so once it is written it is
            // the check's own, and removed however lsc goes; a refused write leaves whatever was there. The name doesn't hold
            // the file's, so a file whose name is near the system's limit still has room for its copy.
            const copy = join(dirname(file), `.pdd-kit-noverify-${randomBytes(8).toString("hex")}.ts`);
            const unwritten = scratchLink(root, copy, show) ?? await writeNewFile(copy, source.lines.map((line, index) => line.replace(/^([ \t]*)\/\/@ verify\b/, "$1//  verify") + source.ends[index]).join("")).then(() => undefined, (error) => error.message);
            if (unwritten !== undefined)
                fail(`PROBLEM    ${show(file)} has //@ verify, and its copy without it can't be written beside it (${unwritten}), so what it leaves out can't be read`);
            else
                try {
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
            const bound = provenanceOf(ts, file, extern.qualified);
            const binding = bound?.anchor;
            const from = bound?.from;
            const through = bound === undefined || bound.via === file || bound.via === resolve(file) ? "" : ` through ${show(bound.via)}`;
            const name = bound?.name;
            const checkedAs = from === undefined ? undefined : checked(from);
            // The import is proved by the file this gate checked only under the very name it imports: each name of one source
            // reads its own imports from where that name puts it, so another name of it is another module of that source.
            const input = checkedAs !== undefined && checkedAs === from ? checkedAs : undefined;
            // Proved only by the function of that name at the checked file's top level, the one lsc extracts under the name, and
            // only when lsc reads that file in the one project it reads this one in.
            const shared = sharedProject(ts, file);
            const sameContext = input === undefined || (shared !== undefined && shared === sharedProject(ts, input));
            const checkedHere = input !== undefined && sameContext && bound?.topLevel === true && name !== undefined && name !== "default" && extracted.get(input)?.functions.includes(name) === true;
            // lsc resolves the contract's names in this file's Lean, against its own functions, types and imports, so the
            // contract says here what was proved there only when each name beyond the function's parameters is resolved alike
            // in both: `undefined`, which lsc reads before any binding (tools/src/resolve.ts, resolveExpr), or a function this
            // file's Lean takes as an extern from the very declaration the name names in the checked file, which this gate
            // proves or carries as an extern of this file in its own right. A call `x.m(…)` is an extern of either file's Lean
            // when that file has one of the name `x.m`, so it is alike when neither has, or both take it from one declaration.
            // A parameter is the clause's own only under the name both files bind at its place: lsc reports the call's labels
            // here, which an overload can give otherwise than the definition the clause was written over.
            const exporter = checkedHere ? extracted.get(input) : undefined;
            const binders = exporter?.signatures.get(name)?.positions?.map(position => position.kind === "simple" || position.kind === "rest" ? position.binds[0] : undefined) ?? [];
            const params = (extern.signature.params ?? []).map(param => param.name).filter((param, index) => binders[index] === param);
            const read = checkedHere ? [...extern.requires, ...extern.ensures].map(clause => clauseNames(clause, params)) : [];
            const same = (one, other) => one !== undefined && other !== undefined && one.from === other.from && one.at === other.at;
            // A name an //@ extern of either file declares is that extern there, with the contract that file gives it, which
            // lsc takes before any import of the name.
            const placedThere = checkedHere ? externSites(sources.get(input)) : [];
            const declaredHere = (named) => placed.some(site => site.name === named) || placedThere.some(site => site.name === named);
            const alike = (named) => {
                if (named === "undefined")
                    return true;
                if (declaredHere(named))
                    return false;
                if (!report.externs.some(other => other.qualified === named) || report.functions.includes(named))
                    return false;
                // The extern here is the checked file's declaration, and so is what the name means at this file's own top level,
                // so no declaration of this file's own stands in for it.
                const there = topLevelDeclaration(ts, input, named);
                return same(provenanceOf(ts, file, named), there) && same(topLevelDeclaration(ts, file, named), there);
            };
            // A call x.m(…) is the extern x.m in a file whose Lean has one, else a call of x's member: alike when both files
            // take the extern from one declaration, or neither has it and x is the clause's own or alike.
            const callAlike = (call) => {
                if (declaredHere(call.name))
                    return false;
                const here = report.externs.some(other => other.qualified === call.name);
                const there = exporter.externs.some(other => other.qualified === call.name);
                if (!here && !there)
                    return call.receiver === undefined || alike(call.receiver);
                return here && there && same(provenanceOf(ts, file, call.name), provenanceOf(ts, input, call.name));
            };
            const foreign = read.some(names => names === undefined) ? "holds text lsc's spec language doesn't" : [
                ...[...new Set(read.flatMap(found => found?.names ?? []))].filter(named => !alike(named)),
                ...[...read.flatMap(found => found?.calls ?? []).reduce((kept, call) => kept.set(call.name, kept.get(call.name)?.receiver === undefined ? call : kept.get(call.name)), new Map()).values()].filter(call => !callAlike(call)).map(call => call.name),
            ].map(named => `\`${named}\``).concat([...new Set(read.flatMap(found => found?.types ?? []))].map(type => `the type \`${type}\``)).join(", ");
            const proved = checkedHere && foreign === "";
            const which = checkedAs !== undefined && input === undefined
                ? `which this gate checks only as ${show(checkedAs)}, another name of that source, which reads its own imports from where that name puts it`
                : !sameContext ? `which this gate checks in ${show(input)}, but lsc reads the two in no one project (one tsconfig.json that holds both), so its contract may name other declarations here`
                    : checkedHere && foreign.startsWith("holds") ? `which this gate checks in ${show(input)}, but its contract ${foreign}, so what it names here can't be read`
                        : checkedHere ? `which this gate checks in ${show(input)}, but its contract names ${foreign}, which lsc resolves in this file's Lean against this file's own functions, types and imports, and this file doesn't import it from where ${show(input)} takes it, so the contract may say something else here than what was proved there`
                            : "which no file this gate checks proves";
            // The importing file's Lean takes the function as an opaque over its TypeScript types, and its contract as an axiom
            // over every value of them: a binder the definition gives another type, as a //@ type line does (nat for a
            // number), makes that axiom say what the proof never covered, which can prove anything (upstream LemmaScript#469).
            const mismatch = checkedHere ? typedImport(extern, extracted.get(input), report, name) : { typed: false, differs: [] };
            // The axiom is the contract lsc writes here, which must be the one the checked file proves: an import lsc reads
            // elsewhere than the gate does gives another.
            const own = checkedHere ? extracted.get(input).contracts.get(name) : undefined;
            const sameContract = own === undefined || (JSON.stringify(own.requires) === JSON.stringify(extern.requires) && JSON.stringify(own.ensures) === JSON.stringify(extern.ensures));
            const clauses = (contract) => [...contract.requires.map(clause => `requires ${clause}`), ...contract.ensures.map(clause => `ensures ${clause}`)].join("; ") || "no contract";
            if (!sameContract)
                fail(`IMPORT     ${show(bound?.via ?? file)}${binding === undefined ? "" : `:${binding.line}`}  imports ${extern.qualified} from ${show(input)}${through}, but lsc's axiom ${extern.flat}_spec here states ${clauses(extern)}, and ${show(input)} proves ${clauses(own)}: lsc read the function from another import than the gate did, so the proof there doesn't cover the axiom here. Import the function under one name from one module everywhere the file reaches`);
            else if (mismatch.differs.length)
                fail(`IMPORT     ${show(bound?.via ?? file)}${binding === undefined ? "" : `:${binding.line}`}  imports ${extern.qualified} from ${show(input)}${through}, ${mismatch.differs.join(", ")}: lsc's opaque ${extern.flat} here takes the types the call declares, and its axiom ${extern.flat}_spec holds for every value of them, so unless lsc shows they are the definition's, it can prove what the proof there never covered. ${mismatch.typed ? "Drop the //@ type line and state the bound as a //@ requires, or don't import the function" : "Declare the function's parameters and result alike in both files, with no destructured parameter and no alias lsc types otherwise, or don't import the function"}`);
            else if (proved)
                lines.push(`proved     ${extern.qualified}  imported from ${show(input)}${through}, which this gate checks too`);
            else {
                // One import carries one assumption: a core's import of an unproved function, which its test's Lean declares too,
                // is counted once for both files, so its one TRUSTED comment carries it.
                // Counted once only for the same import line, extern, declaration and contract: two imports on one line, or two
                // externs whose Lean names flatten alike (a_b and a.b), are two assumptions, each needing its own comment.
                const carriedAt = bound?.anchor === undefined ? undefined : JSON.stringify([bound.via, bound.anchor.line, extern.qualified, bound.from, bound.at, extern.requires, extern.ensures]);
                if (carriedAt !== undefined && carried.has(carriedAt))
                    continue;
                if (carriedAt !== undefined)
                    carried.add(carriedAt);
                sites.push({ label: `imported ${extern.qualified}${through}, ${which} (lsc's opaque ${extern.flat}, assumed deterministic and pure, ${contract})`, ...bound?.anchor === undefined ? {} : { source: bound.anchor.source }, anchors: binding === undefined ? [] : [binding.line] });
            }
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
                fail(`PROBLEM    git ls-files failed, so which files import a refuted SPOT can't be read: ${printedTail(listed.stderr.trim().slice(0, 200))}`);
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
    lemmascriptObligations(ledger, lines, { files, extracted, refutes, show });
    const trust = matchTrusted(sites, [...sources.values()], () => true, root);
    for (const line of trust.lines)
        lines.push(/^(?:MISSING|STRAY) /.test(line) ? ledger.refusal(line) : line);
    // Lean's own account of each file's modules, built first, one file at a time in each Lean run: a SPOT file's types
    // declare the opaque functions its code file defines, so the two can't load into one environment. The builds come
    // first, one package at a time; then the files' runs go side by side, at most `jobs` at once, and their lines come out
    // in the files' order.
    const proofs = await buildProofs(files.filter(file => extracted.has(file)), new Map([...sources].map(([file, source]) => [file, writtenText(source)])), root, run, env, show);
    const accounts = await eachAtMost(files, options.jobs ?? 1, async (file) => {
        const account = { lines: [] };
        const failed = (line) => { account.lines.push(ledger.refusal(line)); };
        const report = extracted.get(file);
        const proof = proofs.get(file);
        if (report === undefined || proof === undefined)
            return account;
        if ("problem" in proof) {
            failed(proof.problem);
            return account;
        }
        const { pkg, lean, modules } = proof;
        const audit = await run([lean.lake, "env", lean.lean, "--run", options.auditProgram, ...modules], pkg, lean.env);
        const parsed = parseLeanAudit(audit.stdout, modules);
        if (audit.code !== 0)
            failed(`PROBLEM    Lean's audit of ${show(file)} exited ${audit.code ?? "without starting"}: ${printedTail((audit.stderr || "").trim().split("\n").slice(-3).join(" "))}`);
        for (const problem of parsed.problems)
            failed(`PROBLEM    Lean's audit of ${show(file)}: ${problem}`);
        if (audit.code === 0 && !parsed.problems.length)
            ledger.evidence("audit", show(file), `Lean's audit of ${modules.length} module(s)`);
        const byName = new Map(parsed.constants.map(constant => [constant.name, constant]));
        /** The axioms lsc writes for the externs it assumes, as `<module>\0<name>`. */
        const generated = new Set(report.externs.filter(extern => extern.requires.length || extern.ensures.length).map(extern => `${leanModule(leanBase(file, writtenText(sources.get(file))), "types")}\0${extern.flat}_spec`));
        for (const name of report.functions) {
            const theorem = byName.get(`${name}.spec`);
            const triple = byName.get(`${name}.spec_triple`);
            if (theorem?.kind === "theorem" && triple?.kind === "def" && parsed.states.get(theorem.name) === triple.name) {
                ledger.evidence("proof", proofKey(name, show(file)), theorem.module);
                account.lines.push(`proved     ${name}  ${show(file)}  ${theorem.module} proves ${name}.spec, the generated ${name}.spec_triple`);
            }
            else
                account.lines.push(`NO PROOF   ${name}  ${show(file)}  no theorem ${name}.spec states the generated ${name}.spec_triple: write prove_correct ${name} in its .proof.lean`);
        }
        const externAxioms = [...new Set([...generated].map(entry => entry.split("\0")[1]))];
        for (const constant of parsed.constants) {
            const externAxiom = generated.has(`${constant.module}\0${constant.name}`);
            if (!passesGate(constant.axioms, externAxioms, constant.kind, externAxiom, constant.extern, constant.implemented_by !== null)) {
                failed(`LEAN       ${constant.module} ${constant.kind} ${constant.user_name}: ${escapes(constant, externAxioms, externAxiom).join("; ")}`);
            }
        }
        const refuted = refutes.get(file);
        if (refuted !== undefined) {
            for (const result of await refuteCheck({ file, source: sources.get(file), refutes: refuted, root, pkg, lean, lsc: lsc, run, env, show, typescript, ledger, lines: account.lines })) {
                if (result.ok)
                    ledger.evidence("refuted", proofKey(result.name, show(file)), "Lean doesn't prove it with its //@ skip off");
                // Lean proving a refuted SPOT is its obligation left without evidence, which the verdict counts.
                if (result.ok || result.verified)
                    account.lines.push(result.line);
                else
                    failed(result.line);
            }
        }
        return account;
    });
    for (const account of accounts)
        lines.push(...account.lines);
    const verdict = ledger.verdict();
    lines.push(...verdict.lines);
    return { text: lines.join("\n"), ok: verdict.justified };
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
/**
 * Each `//@ skip` of the TypeScript file `file`: the refuted SPOTs, and the line of every other skip with the function
 * it is on, if any. lsc reads a directive on any line of a comment, a block comment's too, so every line is read. A
 * refuted SPOT is a whole top-level function of a test file: its declaration starts the line, below a block of comments
 * that holds the skip and its `// pdd_refute:`.
 */
function skipsOf(file, source) {
    const refutes = [];
    const others = [];
    for (const [index, raw] of source.lines.entries()) {
        if (!directive("skip").test(raw))
            continue;
        const line = index + 1;
        const at = codeAfter(source, line + 1);
        const top = at === undefined ? undefined : blockTop(source, at);
        const name = at === undefined || top === undefined || line < top || /^\s/.test(source.code[at - 1]) ? undefined : declaredFunction(source.code[at - 1]);
        const refuted = isTestFile(file) && name !== undefined && source.comments.some(other => other.line >= top && other.line < at && /^\/\/\s*pdd_refute:\s*\S/.test(other.text.trim()));
        if (refuted)
            refutes.push({ name, at: at, skip: line });
        else
            others.push({ line, name });
    }
    return { refutes, others };
}
/** Where `path` really is, as the system stores it: the folder a process started there runs in. `path` where that can't be read. */
const realPathOr = (path) => {
    try {
        return realPathAsStored(path);
    }
    catch {
        return path;
    }
};
/**
 * The obligations of the refuted-SPOT check of `files` (refuteSpots): a `refuted` of each refuted SPOT of each test file
 * it read whole (`refutes`), keyed as the trust account keys it. A file that isn't a test, where no refuted SPOT can be,
 * and a test file with none hold nothing to check; a test file it couldn't read is the check's incomplete source. The
 * lines of a file the check wasn't given come back to print.
 */
function refutedObligations(ledger, lines, read) {
    for (const file of read.files) {
        if (isTestFile(file) && !read.refutes.has(file))
            continue;
        const source = read.show(file);
        const names = new Set((read.refutes.get(file) ?? []).map(refute => refute.name));
        for (const name of names) {
            const unknown = ledger.obligation(source, "refuted", proofKey(name, source), source);
            if (unknown !== undefined)
                lines.push(unknown);
        }
        if (!names.size) {
            const unknown = ledger.nothingToCheck(source);
            if (unknown !== undefined)
                lines.push(unknown);
        }
    }
}
/**
 * The refuted SPOTs of the test files among `files`, each checked as the trust account checks it (refuteCheck), in the
 * Lake package and pinned Lean the account finds for its file: the lines, and what they came to: verified when Lean
 * proves one (the contract allows the answer that SPOT rules out), else refuted when the check's ledger is justified,
 * every refuted SPOT refuted by Lean's own output and every file accounted for (refutedObligations), else unattributed.
 * A `//@ skip` on anything else is the account's to refuse, not this check's. `run` runs Lean and lsc; a file with no
 * refuted SPOT runs nothing.
 */
async function refuteSpots(options) {
    const run = options.run ?? spawnRun;
    const root = resolve(options.root);
    const env = options.env ?? process.env;
    const show = (path) => shownPath(root, path);
    const lines = [];
    const ledger = new TrustLedger();
    let verified = false;
    const problem = (line) => { lines.push(ledger.refusal(line)); };
    // Each file named in the folder it really is in, as lsc reads it (inRealFolder).
    const files = [...new Set(options.files.map(file => inRealFolder(root, resolve(root, file))))];
    for (const file of files)
        ledger.source(show(file));
    // The pinned lsc pdd-kit installed, run by this Node.js, as the trust gate runs it: never an lsc on PATH. It and the
    // TypeScript compiler it carries come from the tools home the check's own shell uses: `env`'s PDD_KIT_TOOLS_HOME, or
    // else its home's as it is (as Node's homedir() reads HOME, or USERPROFILE on Windows), a relative one resolved from
    // the folder the shell's processes really run in, the project copy's real path, as lscHomeSource resolves it there.
    // Looked for only once a refuted SPOT needs it.
    const home = env.PDD_KIT_TOOLS_HOME?.trim() || join((process.platform === "win32" ? env.USERPROFILE : env.HOME) || homedir(), ".pdd-kit", "tools");
    const tools = { ...env, PDD_KIT_TOOLS_HOME: resolve(realPathOr(root), home) };
    let lsc;
    const pinnedLsc = () => {
        try {
            lsc ??= lscPackage(lscPin.version, lscHome(tools)).entry;
        }
        catch (error) {
            lsc = error instanceof Error ? error : new Error(String(error));
        }
        return lsc;
    };
    // Each test file, read whole: a file that isn't a test holds no refuted SPOT.
    const read = new Map();
    for (const file of files.filter(isTestFile)) {
        const text = await readFile(file, "utf8").catch(() => undefined);
        if (text === undefined) {
            lines.push(ledger.incomplete(`PROBLEM    ${show(file)} can't be read, so its refuted SPOTs can't be checked`));
            continue;
        }
        const source = readSourceText(file, text, "typescript");
        read.set(file, { source, refutes: skipsOf(file, source).refutes });
    }
    refutedObligations(ledger, lines, { files, refutes: new Map([...read].map(([file, entry]) => [file, entry.refutes])), show });
    for (const [file, { source, refutes }] of read) {
        if (!refutes.length)
            continue;
        const pkg = await lakePackage(file, root);
        if (pkg === undefined) {
            problem(`PROBLEM    ${show(file)} has no Lake package (no lakefile beside its package.json), so its refuted SPOTs can't be checked`);
            continue;
        }
        const lean = await pinnedLeanEnvironment(pkg, env);
        if ("problem" in lean) {
            problem(`PROBLEM    the refuted SPOTs of ${show(file)} can't be checked: ${lean.problem}`);
            continue;
        }
        const entry = pinnedLsc();
        if (entry instanceof Error) {
            problem(`PROBLEM    the refuted SPOTs of ${show(file)} can't be checked: the pinned lsc can't run: ${entry.message}`);
            continue;
        }
        for (const result of await refuteCheck({ file, source, refutes, root, pkg, lean, lsc: entry, run, env, show, typescript: options.typescript ?? lscTypeScript(tools), ledger, lines })) {
            if (result.ok)
                ledger.evidence("refuted", proofKey(result.name, show(file)), "Lean doesn't prove it with its //@ skip off");
            if (result.verified)
                verified = true;
            // Lean proving a refuted SPOT is its obligation left without evidence, which the verdict counts.
            if (result.ok || result.verified)
                lines.push(result.line);
            else
                problem(result.line);
        }
    }
    // The ledger's lines say why it isn't justified; when it is, every refuted SPOT's own line has said so.
    const verdict = ledger.verdict();
    if (!verdict.justified)
        lines.push(...verdict.lines);
    return { lines, outcome: verified ? "verified" : verdict.justified ? "refuted" : "unattributed" };
}
/** `text` as one line of an account: its first line, without control characters, at most 300 characters. */
const shown = (text) => text.split("\n")[0].replace(/[\x00-\x1f\x7f-\x9f]/g, "").slice(0, 300);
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
 * One block of the refuted SPOTs' check: `head`, then `first` over the attempts, each through pdd_kit_attempt under the
 * commands that scope it, as Lean's tactics `set_option … in` and `open … in`, and last `reach` failing with `marker`,
 * all inside pdd_kit_unbounded (`attemptTactic`). Its lines, and the marker's line and column in them, from 1.
 */
function attemptsBlock(head, attempts, reach, marker) {
    const lines = [head, "  pdd_kit_unbounded (first"];
    for (const { scope, script } of attempts) {
        const opening = [...scope.flatMap(command => indented(command, 6).map((line, index, all) => index === all.length - 1 ? `${line} in` : line)), "      pdd_kit_attempt ("];
        lines.push(`    | ${opening[0].slice(6)}`, ...opening.slice(1), ...indented(script, 8), "      )");
    }
    const last = `        first | done | fail ${JSON.stringify(marker)}`;
    lines.push("    | pdd_kit_reach (", ...reach.map(line => `        ${line}`), last);
    const at = { line: lines.length, column: last.indexOf("fail ") };
    lines.push("      )", "  )");
    return { lines, marker: at };
}
/**
 * The Lean the check defines before the refuted SPOTs. `pdd_kit_attempt t` runs `t` with error recovery and
 * `errToSorry` off, and holds only when `t` closes every goal with no error logged and no `sorry` in the proof. Otherwise
 * it puts the state and the messages back as they were and fails, so `first` tries the next attempt: some tactics
 * (`obtain`'s term, a nested `by` with goals left) log an error and go on with a `sorry`, whatever `first` asks. An
 * attempt that runs out of Lean's limits (recursion depth, heartbeats) fails too, as one that can't close its goals
 * does, and each attempt, and the last step, `pdd_kit_reach`, gets the declaration's whole heartbeat budget, so one
 * attempt's work doesn't use up the next one's. An attempt's budget is the one its options give: Lean's tactic
 * `set_option maxHeartbeats … in`, which an attempt carries from the proof it comes from, changes the option and not the
 * budget, so `pdd_kit_attempt` sets the budget from the option. Lean counts every attempt's heartbeats against the
 * declaration too, so once one has used up its budget, `first` itself would run out on its way to the next attempt, and
 * the block would end in a timeout rather than at its marker: `pdd_kit_unbounded`, around the whole `first`, lifts the
 * declaration's limit there, and only the attempts and the last step are held to a budget.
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
    "elab \"pdd_kit_reach \" t:tactic : tactic => do",
    "  let budget := Core.getMaxHeartbeats (← getOptions)",
    "  withTheReader Core.Context (fun context => { context with maxHeartbeats := budget }) <| withCurrHeartbeats (evalTactic t)",
    "open Lean Elab Tactic in",
    "elab \"pdd_kit_unbounded \" t:tactic : tactic => withTheReader Core.Context (fun context => { context with maxHeartbeats := 0 }) (evalTactic t)",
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
    const text = writtenText(source);
    const starts = [];
    for (let at = 0, index = 0; index < source.lines.length; at += source.lines[index].length + source.ends[index].length, index++)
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
        lines.push(copy + source.ends[index]);
    }
    return { text: lines.join("") };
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
/**
 * Why the gate can't write a scratch file at `path`, beside a file of the project at `root`: a symbolic link on the way
 * to it below `root`, the name itself included, which would put the write where the link leads, or a part of the way
 * that can't be read. The scratch files are written by path, by the gate and by lsc, so this is a check before that use:
 * a link put there in between needs write access to the project's own folder.
 */
function scratchLink(root, path, show) {
    try {
        const link = linkBelow(root, path);
        return link === undefined ? undefined : `${show(path)} is reached through the symbolic link ${show(link)}`;
    }
    catch (error) {
        return error.message;
    }
}
async function refuteCheck(options) {
    const { file, source, root, pkg, lean, lsc, run, env, show } = options;
    /** One block per refuted SPOT, however many //@ skip lines it carries. */
    const refutes = options.refutes.filter((refute, index) => options.refutes.findIndex(other => other.name === refute.name) === index);
    const whole = (why) => [{ ok: false, line: `PROBLEM    the refuted SPOTs of ${show(file)} can't be checked: ${why}` }];
    const dir = dirname(file);
    // The test file's own Lean modules, and the .spec.lean and .proof.lean written for them, are named as lsc names them.
    const base = leanBase(file, writtenText(source));
    const own = base.name;
    const ownFile = (part) => leanFile(base, part);
    // The scratch files' name doesn't hold the test file's, so a file whose name is near the system's limit still has room
    // for them. Each one the check writes is a new file, never written through what has its name (writeNewFile).
    const stem = `pdd-kit-refute-${process.pid}-${randomBytes(6).toString("hex")}`;
    const scratch = join(dir, stem);
    const paths = { ts: `${scratch}.ts`, types: `${scratch}.types.lean`, spec: `${scratch}.spec.lean`, def: `${scratch}.def.lean`, check: `${scratch}.check.lean` };
    const created = [];
    /** Writes `text` as the new scratch file `path`, or says why it can't. */
    const placed = (path, text) => writeNewFile(path, text).then(() => undefined, (error) => `${show(path)} can't be written: ${error.message}`);
    const folder = await mkdtemp(join(tmpdir(), "pdd-kit-refute-"));
    const ownModule = new RegExp(`«${escaped(own)}\\.(types|spec|def)»`, "g");
    /** An import line with the test file's own modules named as the scratch copy's. */
    const mapped = (line) => /^import\s/.test(line) ? line.replace(ownModule, `«${stem}.$1»`) : line;
    try {
        // lsc gen writes the .types.lean and .def.lean beside the copy by path itself, as the check writes the rest.
        for (const path of Object.values(paths)) {
            const linked = scratchLink(root, path, show);
            if (linked !== undefined)
                return whole(`its scratch files can't be written beside it: ${linked}`);
        }
        if (Object.values(paths).some(path => existsSync(path)))
            return whole(`${show(paths.ts)} or a file named after it is already there`);
        const copy = refuteCopy(source, new Set(options.refutes.map(refute => refute.skip)), options.typescript);
        if ("problem" in copy)
            return whole(copy.problem);
        const spec = await readFile(ownFile("spec"), "utf8").catch(() => undefined);
        if (spec !== undefined) {
            const unwritten = await placed(paths.spec, spec.split("\n").map(mapped).join("\n"));
            if (unwritten !== undefined)
                return whole(unwritten);
            created.push(paths.spec);
        }
        // The copy is there only while its own lsc gen runs, alone; lake builds what lsc wrote, never the copy.
        const gen = await inTurn(async () => {
            const unwritten = await placed(paths.ts, copy.text);
            if (unwritten !== undefined)
                return { unwritten };
            try {
                return await run([process.execPath, lsc, "gen", "--backend=lean", paths.ts], root, env);
            }
            finally {
                await rm(paths.ts, { force: true });
                // lsc may have written them before an abort stopped it: they go with the rest, however its run ended.
                for (const path of [paths.types, paths.def])
                    if (existsSync(path))
                        created.push(path);
            }
        });
        if ("unwritten" in gen)
            return whole(gen.unwritten);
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
        // Each line Lean printed that the reader can't read is unread on the ledger, so the account isn't justified, and a
        // reading in part is no input for the check: a SPOT Lean then proves would say nothing.
        const commandsRead = options.ledger.readWhole(readLeanCommands(commands.stdout), `Lean's reading of ${show(ownFile("proof"))}`, options.lines);
        if (!commandsRead.complete)
            return whole(`Lean's reading of ${show(ownFile("proof"))}, command by command, isn't whole: it printed the UNREAD lines above`);
        if (commandsRead.error !== undefined)
            return whole(`Lean stops reading ${at(commandsRead.error.line)}: ${shown(commandsRead.error.text)}`);
        if (commandsRead.header === undefined || commandsRead.count !== commandsRead.records.length)
            return whole(`Lean's reading of ${show(ownFile("proof"))}, command by command, isn't whole: it doesn't open with the file's header and close with the count of its commands`);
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
        /** One block (`attemptsBlock`) added to the check: its first and last lines there, and the marker's line and column. */
        const block = (head, attempts, reach) => {
            const start = check.length + 1;
            const made = attemptsBlock(head, attempts, reach, marker);
            check.push(...made.lines, "");
            return { start, line: start + made.marker.line - 1, column: made.marker.column, end: start + made.lines.length - 1 };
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
        const unwritten = await placed(paths.check, check.join("\n"));
        if (unwritten !== undefined)
            return whole(unwritten);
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
                results.push({ ok: false, verified: true, name: refute.name, line: `NOT REFUTED ${where}  with its //@ skip off, Lean proves it, so the contract allows the answer this refuted SPOT was written to rule out` });
            else if (other === undefined)
                results.push({ ok: true, name: refute.name, line: `refuted    ${where}  Lean doesn't prove it with its //@ skip off, as it must` });
            else
                results.push({ ok: false, name: refute.name, line: `PROBLEM    ${where}  with its //@ skip off, Lean didn't reach its claim: ${shown(other.text)}` });
        });
        return results;
    }
    finally {
        for (const path of created)
            await rm(path, { force: true });
        await rm(folder, { recursive: true, force: true });
    }
}
return { spawnRun, readExtract, lscTypeScript, importBindings, moduleSpecifiers, lakePackage, lemmascriptTrust, refuteSpots, attemptsBlock, attemptTactic, refuteCopy };
})();

// readers/fstar-rules.ts
const module_readers_fstar_rules = (() => {
/**
 * The rules of what F* prints when it checks a file with `--message_format json`, as plain functions of text with no
 * regular expression, so each is proved as written: how its output splits into lines, what each line is before any JSON
 * is read, and the lines a report writes for what was read. readers/fstar.ts reads F*'s output through them, and
 * backends/fstar-kit/report.ts writes its report through them. JSON.parse, and the check that a line holds an issue in
 * F*'s own shape, stay in readers/fstar.ts.
 *
 * The functions marked "a rule" restate a loop as a recursive definition; the contracts use them, and the callers never
 * call them.
 *
 * The domain: any text with no lone surrogate, and issue numbers and lines that are safe integers, as readers/fstar.ts
 * checks them. The proof counts a text in code points, and JavaScript in UTF-16 code units; the results are the same
 * either way in the domain, since every character these rules look for is in the Basic Multilingual Plane and the
 * split only cuts at a line feed. test/fstar-rules-domain.test.ts checks the edges in Node, lone surrogates included,
 * against the regular expressions these rules replace.
 */
/** A rule: how JavaScript splits `text` at each line feed from its character `i` on, with `line` read so far and `lines` before it. */
//@ pure
function piecesFrom(text, i, line, lines) {
    //@ type i nat
    //@ decreases text.length - i
    if (i >= text.length)
        return [...lines, line];
    const c = text.slice(i, i + 1);
    if (c === "\n")
        return piecesFrom(text, i + 1, "", [...lines, line]);
    return piecesFrom(text, i + 1, line + c, lines);
}
/** `text` split at each line feed and only there, as JavaScript's split at a line feed gives it. */
function splitPieces(text) {
    //@ type i nat
    //@ type start nat
    //@ ensures \result === piecesFrom(text, 0, "", [])
    const pieces = [];
    let start = 0;
    let i = 0;
    while (i < text.length) {
        //@ invariant start <= i && i <= text.length
        //@ invariant piecesFrom(text, i, text.slice(start, i), pieces) === piecesFrom(text, 0, "", [])
        //@ decreases text.length - i
        if (text.slice(i, i + 1) === "\n") {
            pieces.push(text.slice(start, i));
            start = i + 1;
        }
        i = i + 1;
    }
    pieces.push(text.slice(start, text.length));
    return pieces;
}
/** `piece` without the one carriage return it ends with, or `piece` itself when it ends with none. */
function withoutReturn(piece) {
    // Note: the rule itself, so a proof that imports this file can apply it to a given piece.
    //@ ensures piece.length > 0 && piece.slice(piece.length - 1, piece.length) === "\r" ==> \result === piece.slice(0, piece.length - 1)
    //@ ensures !(piece.length > 0 && piece.slice(piece.length - 1, piece.length) === "\r") ==> \result === piece
    if (piece.length > 0 && piece.slice(piece.length - 1, piece.length) === "\r")
        return piece.slice(0, piece.length - 1);
    return piece;
}
/** A rule: the lines of `pieces` from `i` on, after `lines`: each piece but the last without its carriage return, and the last as it is. */
//@ pure
function linesFrom(pieces, i, lines) {
    //@ type i nat
    //@ decreases pieces.length - i
    if (i >= pieces.length)
        return lines;
    if (i + 1 >= pieces.length)
        return [...lines, pieces[i]];
    return linesFrom(pieces, i + 1, [...lines, withoutReturn(pieces[i])]);
}
/** The lines of F*'s `output`, as JavaScript's split at `\r?\n` gives them: split at each line feed, with one carriage return before it dropped. */
function splitOutput(output) {
    //@ type i nat
    // The F* output rule splits F*'s output at each line feed, and drops one carriage return before each line feed and no other character.
    //@ ensures \result === linesFrom(piecesFrom(output, 0, "", []), 0, [])
    const pieces = splitPieces(output);
    const lines = [];
    let i = 0;
    while (i < pieces.length) {
        //@ invariant i <= pieces.length
        //@ invariant linesFrom(pieces, i, lines) === linesFrom(pieces, 0, [])
        //@ decreases pieces.length - i
        if (i + 1 < pieces.length)
            lines.push(withoutReturn(pieces[i]));
        else
            lines.push(pieces[i]);
        i = i + 1;
    }
    return lines;
}
/** Whether `c` is one character JavaScript's `\s` reads as a space. */
function isJsSpace(c) {
    // Note: the rule itself, so a loop that calls this function reads its answer as the rule.
    //@ ensures \result === isJsSpace(c)
    return c === "\t" || c === "\n" || c === "\v" || c === "\f" || c === "\r" || c === " " || c === "\u00a0" || c === "\u1680" ||
        c.length === 1 && c >= "\u2000" && c <= "\u200a" || c === "\u2028" || c === "\u2029" || c === "\u202f" || c === "\u205f" ||
        c === "\u3000" || c === "\ufeff";
}
/** A rule: whether `word` from its character `i` on holds no character `\s` reads as a space. */
//@ pure
function spaceFreeFrom(word, i) {
    //@ type i nat
    //@ decreases word.length - i
    if (i >= word.length)
        return true;
    if (isJsSpace(word.slice(i, i + 1)))
        return false;
    return spaceFreeFrom(word, i + 1);
}
/** Whether `word` is one character or more and none of them a space as `\s` reads one: what `\S+` matches whole. */
function isWord(word) {
    //@ type i nat
    //@ ensures \result <==> (word.length > 0 && spaceFreeFrom(word, 0))
    let none = true;
    let i = 0;
    while (i < word.length) {
        //@ invariant i <= word.length
        //@ invariant (none && spaceFreeFrom(word, i)) <==> spaceFreeFrom(word, 0)
        //@ decreases word.length - i
        if (isJsSpace(word.slice(i, i + 1)))
            none = false;
        i = i + 1;
    }
    return word.length > 0 && none;
}
/** A rule: the name `line` gives after `head`, when it is `head` and then a word; "" when it isn't. */
//@ pure
function nameRule(line, head) {
    const rest = line.slice(head.length, line.length);
    if (line.slice(0, head.length) === head && rest.length > 0 && spaceFreeFrom(rest, 0))
        return rest;
    return "";
}
/** The name `line` gives after `head`, when it is `head` and then a word; "" when it isn't. */
function nameAfter(line, head) {
    //@ ensures \result === nameRule(line, head)
    const rest = line.slice(head.length, line.length);
    if (line.slice(0, head.length) === head && isWord(rest))
        return rest;
    return "";
}
/** Whether `c` is one decimal digit. */
function isDigit(c) {
    return c.length === 1 && c >= "0" && c <= "9";
}
/** Whether `digits` from its character `i` on are all decimal digits. */
//@ pure
function digitsFrom(digits, i) {
    //@ type i nat
    //@ decreases digits.length - i
    if (i >= digits.length)
        return true;
    if (!isDigit(digits.slice(i, i + 1)))
        return false;
    return digitsFrom(digits, i + 1);
}
/**
 * Whether `digits` is a count F* writes as "N errors were": 2 to 9, or 2 to 15 digits with no leading zero, as OCaml
 * prints an int. The length is tested first, so the digits are read only in a count of at most 15.
 */
function isManyCount(digits) {
    return digits.length === 1 && digits >= "2" && digits <= "9" ||
        digits.length >= 2 && digits.length <= 15 && digits.slice(0, 1) !== "0" && digitsFrom(digits, 0);
}
/** The number the decimal digits of `digits` from `i` on make, read after `value`. */
//@ pure
function valueFrom(digits, i, value) {
    //@ type i nat
    //@ decreases digits.length - i
    if (i >= digits.length)
        return value;
    return valueFrom(digits, i + 1, value * 10 + "0123456789".indexOf(digits.slice(i, i + 1)));
}
/** Whether `line` is F*'s line for 2 errors or more: the count, then " errors were reported (see above)". */
function isManyErrorsLine(line) {
    const space = line.indexOf(" ");
    if (space <= 0)
        return false;
    return line.slice(space, line.length) === " errors were reported (see above)" && isManyCount(line.slice(0, space));
}
/**
 * How many errors `line` says F* reported, in F*'s own forms: 1, the count of its line for more, 0 when it says every
 * condition was discharged, and -1 for any other line. A count is read only once its line is in F*'s form, so its
 * digits are at most 15.
 */
function errorCount(line) {
    // Note: the rule itself, so a function that calls this one reads its answer as the rule.
    //@ ensures \result === errorCount(line)
    if (line === "1 error was reported (see above)")
        return 1;
    if (line === "All verification conditions discharged successfully")
        return 0;
    const space = line.indexOf(" ");
    if (space > 0 && isManyErrorsLine(line))
        return valueFrom(line.slice(0, space), 0, 0);
    return 0 - 1;
}
/** What `line` of F*'s output is, before any JSON is read. */
function readLine(line) {
    // The F* line rule reads a line as an issue to check only when it starts with {, and as a module verified, an error count or every condition discharged only when the whole line is in F*'s own form.
    //@ ensures \result.kind === "blank" <==> line === ""
    //@ ensures \result.kind === "issue" <==> line.slice(0, 1) === "{"
    //@ ensures \result.kind === "verified" <==> (nameRule(line, "Verified module: ") !== "" || nameRule(line, "Verified i'face (or impl+i'face): ") !== "")
    //@ ensures \result.kind === "verified" ==> \result.iface === (nameRule(line, "Verified module: ") === "") && \result.name === (\result.iface ? nameRule(line, "Verified i'face (or impl+i'face): ") : nameRule(line, "Verified module: "))
    //@ ensures \result.kind === "errors" <==> errorCount(line) >= 0
    //@ ensures \result.kind === "errors" ==> \result.count === errorCount(line)
    //@ ensures \result.kind === "unread" <==> (line !== "" && line.slice(0, 1) !== "{" && nameRule(line, "Verified module: ") === "" && nameRule(line, "Verified i'face (or impl+i'face): ") === "" && errorCount(line) < 0)
    if (line === "")
        return { kind: "blank", name: "", iface: false, count: 0 };
    if (line.slice(0, 1) === "{")
        return { kind: "issue", name: "", iface: false, count: 0 };
    const implementation = nameAfter(line, "Verified module: ");
    if (implementation !== "")
        return { kind: "verified", name: implementation, iface: false, count: 0 };
    const iface = nameAfter(line, "Verified i'face (or impl+i'face): ");
    if (iface !== "")
        return { kind: "verified", name: iface, iface: true, count: 0 };
    const count = errorCount(line);
    if (count >= 0)
        return { kind: "errors", name: "", iface: false, count };
    return { kind: "unread", name: "", iface: false, count: 0 };
}
/** The report's line for a module or interface F* verified. */
function verifiedLine(verified) {
    // Note: the rule itself, so a proof that imports this file can apply it to a given module.
    //@ ensures \result === "F* says: Verified " + (verified.iface ? "i'face (or impl+i'face)" : "module") + ": " + verified.name
    return `F* says: Verified ${verified.iface ? "i'face (or impl+i'face)" : "module"}: ${verified.name}`;
}
/** The report's line for `issue`: an error, a reported assumption (335) or an admitted goal (296), or "" for any other. */
function issueLine(issue) {
    // The F* report writes a line for an issue exactly when it is an error, a reported assumption (335) or an admitted goal (296), with its number (-1 for none), file (? for none), line and text.
    //@ ensures issue.level === "Error" ==> \result === "ERROR " + (issue.numbered ? issue.number : -1) + " " + (issue.fileKnown ? issue.file : "?") + ":" + issue.line + ": " + issue.text
    //@ ensures issue.level !== "Error" && issue.numbered && issue.number === 335 ==> \result === "ASSUMPTION reported (335) " + (issue.fileKnown ? issue.file : "?") + ":" + issue.line + ": " + issue.text
    //@ ensures issue.level !== "Error" && issue.numbered && issue.number === 296 ==> \result === "ADMITTED GOAL reported (296) " + (issue.fileKnown ? issue.file : "?") + ":" + issue.line + ": " + issue.text
    //@ ensures issue.level !== "Error" && !(issue.numbered && (issue.number === 335 || issue.number === 296)) ==> \result === ""
    const place = `${issue.fileKnown ? issue.file : "?"}:${issue.line}`;
    const number = issue.numbered ? issue.number : -1;
    if (issue.level === "Error")
        return `ERROR ${number} ${place}: ${issue.text}`;
    if (issue.numbered && issue.number === 335)
        return `ASSUMPTION reported (335) ${place}: ${issue.text}`;
    if (issue.numbered && issue.number === 296)
        return `ADMITTED GOAL reported (296) ${place}: ${issue.text}`;
    return "";
}
/** A rule: the report's lines for `verified` from `i` on, after `found`, in order. */
//@ pure
function verifiedFrom(verified, i, found) {
    //@ type i nat
    //@ decreases verified.length - i
    if (i >= verified.length)
        return found;
    return verifiedFrom(verified, i + 1, [...found, verifiedLine(verified[i])]);
}
/** A rule: the report's lines for `issues` from `i` on, after `notes`: each issue's line, in order, leaving out the issues that have none. */
//@ pure
function notesFrom(issues, i, notes) {
    //@ type i nat
    //@ decreases issues.length - i
    if (i >= issues.length)
        return notes;
    if (issueLine(issues[i]) === "")
        return notesFrom(issues, i + 1, notes);
    return notesFrom(issues, i + 1, [...notes, issueLine(issues[i])]);
}
/** The report's line saying how many lines F* printed that the reader couldn't read. */
function unreadNote(count) {
    // Note: the rule itself, so a proof that imports this file can apply it to a given count.
    //@ ensures \result === count + " line(s) F* printed that pdd-kit can't read; read the raw output"
    return `${count} line(s) F* printed that pdd-kit can't read; read the raw output`;
}
/** What F* said, as lines to read: each of `verified`, then each of `issues` that is an error, a reported assumption or an admitted goal, in order, then how many lines couldn't be read when `unread` is above 0. */
function describeReport(verified, issues, unread) {
    //@ type i nat
    //@ type k nat
    // The F* report lists each module or interface F* verified, then every error, reported assumption (335) and admitted goal (296) in F*'s order, then how many lines it couldn't read.
    //@ ensures unread > 0 ==> \result === verifiedFrom(verified, 0, []).concat(notesFrom(issues, 0, [])).concat([unreadNote(unread)])
    //@ ensures unread <= 0 ==> \result === verifiedFrom(verified, 0, []).concat(notesFrom(issues, 0, []))
    const lines = [];
    let i = 0;
    while (i < verified.length) {
        //@ invariant i <= verified.length
        //@ invariant verifiedFrom(verified, i, lines) === verifiedFrom(verified, 0, [])
        //@ decreases verified.length - i
        lines.push(verifiedLine(verified[i]));
        i = i + 1;
    }
    const notes = [];
    let k = 0;
    while (k < issues.length) {
        //@ invariant k <= issues.length
        //@ invariant notesFrom(issues, k, notes) === notesFrom(issues, 0, [])
        //@ decreases issues.length - k
        const note = issueLine(issues[k]);
        if (note !== "")
            notes.push(note);
        k = k + 1;
    }
    if (unread > 0)
        return lines.concat(notes).concat([unreadNote(unread)]);
    return lines.concat(notes);
}
// The spot functions: exact answers, each proved from the contracts above alone, and each run by fstar-rules.test.ts. They
// sit here, beside the rules their contracts name, so their proofs see those rules.
// pdd_spot: a Windows line end splits like a line feed, a blank line stays, and a carriage return with no line feed after it stays.
//@ ensures \result === ["a", "b", "", "c\r"]
function spotSplitWindows() {
    return splitOutput("a\r\nb\n\nc\r");
}
// pdd_spot: only one carriage return before a line feed is dropped.
//@ ensures \result === ["x\r", "y"]
function spotSplitTwoReturns() {
    return splitOutput("x\r\r\ny");
}
// pdd_spot: an empty output is one empty line.
//@ ensures \result === [""]
function spotSplitEmpty() {
    return splitOutput("");
}
// pdd_spot: F*'s line for a module it verified reads as that module.
//@ ensures \result.kind === "verified" && \result.name === "Func_pay" && \result.iface === false
function spotVerifiedModule() {
    return readLine("Verified module: Func_pay");
}
// pdd_spot: F*'s line for an interface it verified reads as that interface.
//@ ensures \result.kind === "verified" && \result.name === "Func_pay" && \result.iface === true
function spotVerifiedInterface() {
    return readLine("Verified i'face (or impl+i'face): Func_pay");
}
// pdd_spot: a verified line with no name is unread.
//@ ensures \result === "unread"
function spotVerifiedWithoutName() {
    const read = readLine("Verified module: ");
    return read.kind;
}
// pdd_spot: a verified line with more after the name is unread, never read as a shorter name.
//@ ensures \result === "unread"
function spotVerifiedWithTiming() {
    const read = readLine("Verified module: M (12 milliseconds)");
    return read.kind;
}
// pdd_spot: F*'s line for one error reads as a count of 1.
//@ ensures \result.kind === "errors" && \result.count === 1
function spotOneError() {
    return readLine("1 error was reported (see above)");
}
// pdd_spot: F*'s line for more errors reads as their count.
//@ ensures \result.kind === "errors" && \result.count === 3
function spotThreeErrors() {
    return readLine("3 errors were reported (see above)");
}
// pdd_spot: a count of 15 digits reads whole.
//@ ensures \result.kind === "errors" && \result.count === 123456789012345
function spotFifteenDigits() {
    return readLine("123456789012345 errors were reported (see above)");
}
// pdd_spot: a count of 16 digits is unread.
//@ ensures \result === "unread"
function spotSixteenDigits() {
    const read = readLine("1234567890123456 errors were reported (see above)");
    return read.kind;
}
// pdd_spot: a count with a leading zero is unread.
//@ ensures \result === "unread"
function spotLeadingZero() {
    const read = readLine("02 errors were reported (see above)");
    return read.kind;
}
// pdd_spot: one error in the form F* uses for more is unread.
//@ ensures \result === "unread"
function spotOneInPluralForm() {
    const read = readLine("1 errors were reported (see above)");
    return read.kind;
}
// pdd_spot: no errors in the form F* uses for more is unread.
//@ ensures \result === "unread"
function spotZeroInPluralForm() {
    const read = readLine("0 errors were reported (see above)");
    return read.kind;
}
// pdd_spot: a line with no space is no count of errors, whatever it holds.
//@ ensures \result === false
function spotNoSpaceNoCount() {
    return isManyErrorsLine("3");
}
// pdd_spot: F*'s line that every condition was discharged reads as a count of 0.
//@ ensures \result.kind === "errors" && \result.count === 0
function spotDischarged() {
    return readLine("All verification conditions discharged successfully");
}
// pdd_spot: a line that starts with a brace goes to the JSON check, whatever follows.
//@ ensures \result === "issue"
function spotBraceIsIssue() {
    const read = readLine("{not json");
    return read.kind;
}
// pdd_spot: a brace after spaces is unread.
//@ ensures \result === "unread"
function spotIndentedBrace() {
    const read = readLine("  {\"msg\":[]}");
    return read.kind;
}
// pdd_spot: an empty line is blank.
//@ ensures \result === "blank"
function spotBlank() {
    const read = readLine("");
    return read.kind;
}
// pdd_spot: an error with no number and no file is written with -1 and ?.
//@ ensures \result === "ERROR -1 ?:0: Assertion failed"
function spotErrorWithoutNumber() {
    return issueLine({ level: "Error", numbered: false, number: 0, fileKnown: false, file: "", line: 0, text: "Assertion failed" });
}
// pdd_spot: a warning with no number writes no line, whatever its number field holds.
//@ ensures \result === ""
function spotUnnumberedWarning() {
    return issueLine({ level: "Warning", numbered: false, number: 335, fileKnown: true, file: "M.fst", line: 3, text: "x" });
}
// pdd_spot: the report lists the module, then the error, the assumption and the admitted goal in order, leaving out another warning, then the unread count.
//@ ensures \result === ["F* says: Verified module: M", "ERROR 19 M.fst:5: Assertion failed", "ASSUMPTION reported (335) M.fst:3: assume", "ADMITTED GOAL reported (296) M.fst:7: tadmit", "2 line(s) F* printed that pdd-kit can't read; read the raw output"]
function spotReport() {
    return describeReport([{ name: "M", iface: false }], [
        { level: "Error", numbered: true, number: 19, fileKnown: true, file: "M.fst", line: 5, text: "Assertion failed" },
        { level: "Warning", numbered: true, number: 335, fileKnown: true, file: "M.fst", line: 3, text: "assume" },
        { level: "Warning", numbered: true, number: 247, fileKnown: true, file: "M.fst", line: 4, text: "other" },
        { level: "Warning", numbered: true, number: 296, fileKnown: true, file: "M.fst", line: 7, text: "tadmit" },
    ], 2);
}
// pdd_spot: with every line read, the report writes no unread count.
//@ ensures \result === ["F* says: Verified i'face (or impl+i'face): M"]
function spotReportAllRead() {
    return describeReport([{ name: "M", iface: true }], [], 0);
}
return { piecesFrom, splitPieces, withoutReturn, linesFrom, splitOutput, isJsSpace, spaceFreeFrom, isWord, nameRule, nameAfter, isDigit, digitsFrom, isManyCount, valueFrom, isManyErrorsLine, errorCount, readLine, verifiedLine, issueLine, verifiedFrom, notesFrom, unreadNote, describeReport, spotSplitWindows, spotSplitTwoReturns, spotSplitEmpty, spotVerifiedModule, spotVerifiedInterface, spotVerifiedWithoutName, spotVerifiedWithTiming, spotOneError, spotThreeErrors, spotFifteenDigits, spotSixteenDigits, spotLeadingZero, spotOneInPluralForm, spotZeroInPluralForm, spotNoSpaceNoCount, spotDischarged, spotBraceIsIssue, spotIndentedBrace, spotBlank, spotErrorWithoutNumber, spotUnnumberedWarning, spotReport, spotReportAllRead };
})();

// readers/fstar.ts
const module_readers_fstar = (() => {
const { printedText } = module_workflows_lib_printed_path;
/**
 * The reader of what F* prints when it checks a file with `--message_format json`: each issue as the JSON line F* prints
 * for it, and each of F*'s own lines that say what it verified or how many errors it reported. Every other line is
 * unread, so a caller refuses rather than take a line it can't read as nothing said.
 *
 * The shapes are F*'s own (FStarC.Errors' `json_of_issue`, FStarC.Range.Type's `json_of_range`, and FStarC.Main's
 * `finished_message`, at the pinned F*): an issue is `{ msg, level, range, number, ctx }`, its level one of `Error`,
 * `Warning`, `Info` and `NotImplemented`, its range `null` or `{ def, use }`, each a file and two positions.
 */
const { readLine, splitOutput } = module_readers_fstar_rules;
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
 * each other line that isn't blank, unread. fstar-rules.ts splits the output and reads each line's form; a line that
 * starts with `{` is an issue only when it holds one in F*'s shape.
 */
function readFStarOutput(output) {
    const records = [];
    const unread = [];
    for (const line of splitOutput(output)) {
        const read = readLine(line);
        if (read.kind === "blank")
            continue;
        const issue = read.kind === "issue" ? issueOf(line) : undefined;
        if (issue !== undefined)
            records.push({ kind: "issue", issue });
        else if (read.kind === "verified")
            records.push({ kind: "verified", module: read.name, iface: read.iface });
        else if (read.kind === "errors")
            records.push({ kind: "errors", count: read.count });
        else
            unread.push(printedText(line));
    }
    return { records, unread };
}
return { readFStarOutput };
})();

// backends/fstar-kit/fstar-lexer-rules.ts
const module_backends_fstar_kit_fstar_lexer_rules = (() => {
// The F* source scan's reading of an F* or Pulse file, as fstar-lexer.ts's port of F*'s lexer reads it: at each offset,
// the longest match among F*'s rules, a tie going to the earlier rule; what is a comment, a string's body, white space or
// a token; and where a fenced ``` block's body ends. fstar-lexer.ts hands in the text as `units`, an ASCII string as long
// as the text in UTF-16 code units: each unit that is ASCII as itself, and each other as U+007F, DEL. No rule compares a
// unit with anything but a printable ASCII literal or a line feed: white space and line breaks are read from the tables. With it come eight tables over the same offsets, strings of 0s and 1s
// that fstar-lexer.ts reads from F*'s Unicode tables, each set at a code point's first unit (see `Tables`). LemmaScript's
// string model is JavaScript's on ASCII strings, so the proof's offsets are the text's UTF-16 offsets; what Unicode puts
// in the tables is trusted. This file only decides, so LemmaScript proves it (fstar-lexer-rules.proof.lean).
//
// The answer is `fstarMarks`: a string as long as the text, one mark per unit. A space is white space, or the `// IN F*:`
// F* reads as white space, both kept. `#` is a comment's unit and `*` a string body's, both of which the scan blanks. A
// letter starts a token F* reads as code (`tokenLetter` says which kind), and `-` goes on with the token. `p` is a pragma
// that sets options, and `v` the string right after one, whose value is those options.
//
// The functions marked "a rule" restate a reader as plain recursion. The contracts use them; fstar-lexer.ts never calls them.
const R_ANY = 0;
const R_CODE = 1;
const R_IDENT = 2;
const R_NAME = 3;
const R_BACKTICK = 4;
const R_WHITE = 5;
const R_EARLY = 6;
const R_BLOCK = 7;
const R_LANG = 8;
const R_KEYWORD = 9;
const R_COMMENT = 10;
const R_IN_FSTAR = 11;
const R_LINE_COMMENT = 12;
const R_STRING = 13;
const R_GREATER = 14;
const R_OPERATOR = 15;
const K_WHITE = 0;
const K_IDENT = 1;
const K_DIGIT = 2;
const K_HEX = 3;
const K_OCT = 4;
const K_BIN = 5;
const K_SYMBOL = 6;
const K_OP = 7;
const K_LINE = 8;
/** The unit at `at`, or "" at or past `limit`. */
function unitIn(units, limit, at) {
    //@ type limit nat
    //@ type at nat
    //@ ensures \result === unitIn(units, limit, at)
    return at < limit ? units.slice(at, at + 1) : "";
}
/** Whether the table holds a 1 at `at`; false at or past `limit`. */
function flagIn(flags, limit, at) {
    //@ type limit nat
    //@ type at nat
    //@ ensures \result === flagIn(flags, limit, at)
    return at < limit && flags.slice(at, at + 1) === "1";
}
/** Whether a line break is at `at`, before `limit`. */
function breakIn(t, limit, at) {
    //@ type limit nat
    //@ type at nat
    //@ ensures \result === breakIn(t, limit, at)
    return at < limit && (t.lineBreak.slice(at, at + 1) === "1" || t.lineBreak.slice(at, at + 1) === "2");
}
/** Whether a carriage return is at `at`, before `limit`. */
function returnIn(t, limit, at) {
    //@ type limit nat
    //@ type at nat
    //@ ensures \result === returnIn(t, limit, at)
    return at < limit && t.lineBreak.slice(at, at + 1) === "2";
}
/** Whether the character at `at` takes two units, both before `limit`. */
function wideIn(t, limit, at) {
    //@ type limit nat
    //@ type at nat
    //@ ensures \result === wideIn(t, limit, at)
    return flagIn(t.wide, limit, at) && at + 2 <= limit;
}
/** Where the character at `at` ends. */
function nextIn(t, limit, at) {
    //@ type limit nat
    //@ type at nat
    //@ ensures \result === nextIn(t, limit, at)
    return wideIn(t, limit, at) ? at + 2 : at + 1;
}
/** Where `s` ends when it is at `at`, wholly before `limit`; `at` itself when it isn't. */
function lit(units, limit, at, s) {
    //@ type limit nat
    //@ type at nat
    //@ ensures \result === lit(units, limit, at, s)
    return at + s.length <= limit && units.slice(at, at + s.length) === s ? at + s.length : at;
}
/** Where `s` ends when it is at `at`, `at` being past `none`; `none` when it isn't. */
function litAfter(units, limit, at, s, none) {
    //@ type limit nat
    //@ type at nat
    //@ type none nat
    //@ ensures \result === litAfter(units, limit, at, s, none)
    return none < at && at < lit(units, limit, at, s) ? lit(units, limit, at, s) : none;
}
/** The larger of two offsets. */
function maxOf(a, b) {
    //@ type a nat
    //@ type b nat
    //@ ensures \result === maxOf(a, b)
    return a >= b ? a : b;
}
function isDigitU(u) {
    //@ ensures \result === isDigitU(u)
    return u === "0" || u === "1" || u === "2" || u === "3" || u === "4" || u === "5" || u === "6" || u === "7" || u === "8" || u === "9";
}
function isHexU(u) {
    //@ ensures \result === isHexU(u)
    return isDigitU(u) || u === "a" || u === "b" || u === "c" || u === "d" || u === "e" || u === "f" || u === "A" || u === "B" || u === "C"
        || u === "D" || u === "E" || u === "F";
}
function isOctU(u) {
    //@ ensures \result === isOctU(u)
    return u === "0" || u === "1" || u === "2" || u === "3" || u === "4" || u === "5" || u === "6" || u === "7";
}
/** Whether `u` is one of F*'s operator characters, `!$%&*+-.<>=?^|~:@#\/`. */
function isOpU(u) {
    //@ ensures \result === isOpU(u)
    return u === "!" || u === "$" || u === "%" || u === "&" || u === "*" || u === "+" || u === "-" || u === "." || u === "<" || u === ">"
        || u === "=" || u === "?" || u === "^" || u === "|" || u === "~" || u === ":" || u === "@" || u === "#" || u === "\\" || u === "/";
}
/** Whether `u` is one of F*'s symbol characters, `!~?|&=<>$@^+-*\/%.:`. */
function isSymbolU(u) {
    //@ ensures \result === isSymbolU(u)
    return u === "!" || u === "~" || u === "?" || u === "|" || u === "&" || u === "=" || u === "<" || u === ">" || u === "$" || u === "@"
        || u === "^" || u === "+" || u === "-" || u === "*" || u === "/" || u === "%" || u === "." || u === ":";
}
/** Whether the character at `at`, before `limit`, is of the run kind `kind` (one of the `K_` codes). */
function inClass(units, t, limit, at, kind) {
    //@ type limit nat
    //@ type at nat
    //@ ensures \result === inClass(units, t, limit, at, kind)
    if (kind === K_WHITE)
        return flagIn(t.white, limit, at);
    if (kind === K_IDENT)
        return flagIn(t.identChar, limit, at);
    if (kind === K_LINE)
        return at < limit && !breakIn(t, limit, at);
    if (kind === K_DIGIT)
        return isDigitU(unitIn(units, limit, at));
    if (kind === K_HEX)
        return isHexU(unitIn(units, limit, at));
    if (kind === K_OCT)
        return isOctU(unitIn(units, limit, at));
    if (kind === K_BIN)
        return unitIn(units, limit, at) === "0" || unitIn(units, limit, at) === "1";
    if (kind === K_SYMBOL)
        return isSymbolU(unitIn(units, limit, at));
    return isOpU(unitIn(units, limit, at));
}
/** A rule: the end of the run of characters of kind `kind` from `at` on, a character at a time; `at` when none is there. */
function runRule(units, t, limit, at, kind) {
    //@ type limit nat
    //@ type at nat
    //@ ensures \result === runRule(units, t, limit, at, kind)
    //@ decreases limit - at
    if (at >= limit || !inClass(units, t, limit, at, kind))
        return at;
    if (wideIn(t, limit, at))
        return runRule(units, t, limit, at + 2, kind);
    return runRule(units, t, limit, at + 1, kind);
}
/** The end of the run of characters of kind `kind` from `at` on. */
function run(units, t, limit, at, kind) {
    //@ type limit nat
    //@ type at nat
    //@ ensures \result === runRule(units, t, limit, at, kind)
    let scan = at;
    let going = at < limit && inClass(units, t, limit, at, kind);
    while (going) {
        //@ invariant going === (scan < limit && inClass(units, t, limit, scan, kind))
        //@ invariant runRule(units, t, limit, scan, kind) === runRule(units, t, limit, at, kind)
        //@ decreases limit - scan
        scan = wideIn(t, limit, scan) ? scan + 2 : scan + 1;
        going = scan < limit && inClass(units, t, limit, scan, kind);
    }
    return scan;
}
/** A rule: `c` once for each offset from `from` up to `to`. */
function fillRule(c, from, to) {
    //@ type from nat
    //@ type to nat
    //@ ensures \result === fillRule(c, from, to)
    //@ decreases to - from
    if (from >= to)
        return "";
    return c + fillRule(c, from + 1, to);
}
/** `c` once for each offset from `from` up to `to`. */
function fill(c, from, to) {
    //@ type from nat
    //@ type to nat
    //@ ensures \result === fillRule(c, from, to)
    let out = "";
    let at = from;
    while (at < to) {
        //@ invariant out + fillRule(c, at, to) === fillRule(c, from, to)
        //@ decreases to - at
        out = out + c;
        at = at + 1;
    }
    return out;
}
/** Where the line break at `at` ends, `\r\n` being one; `at` when none is there. */
function newlineEnd(units, t, limit, at) {
    //@ type limit nat
    //@ type at nat
    //@ ensures \result === newlineEnd(units, t, limit, at)
    if (returnIn(t, limit, at) && unitIn(units, limit, at + 1) === "\n")
        return at + 2;
    return breakIn(t, limit, at) ? nextIn(t, limit, at) : at;
}
/** Where the escape at `at` ends: `\` and one of `\"'bfntrv0`, `\x` and two hex digits, or `\u` and four; `at` when none is there. */
function escapeEnd(units, limit, at) {
    //@ type limit nat
    //@ type at nat
    //@ ensures \result === escapeEnd(units, limit, at)
    if (unitIn(units, limit, at) !== "\\")
        return at;
    const c = unitIn(units, limit, at + 1);
    if (c === "\\" || c === "\"" || c === "'" || c === "b" || c === "f" || c === "n" || c === "t" || c === "r" || c === "v" || c === "0")
        return at + 2;
    if (c === "x" && isHexU(unitIn(units, limit, at + 2)) && isHexU(unitIn(units, limit, at + 3)))
        return at + 4;
    if (c === "u" && isHexU(unitIn(units, limit, at + 2)) && isHexU(unitIn(units, limit, at + 3)) && isHexU(unitIn(units, limit, at + 4))
        && isHexU(unitIn(units, limit, at + 5)))
        return at + 6;
    return at;
}
/** Where the character or escape a character literal holds at `at` ends; `at` when none is there. */
function charEnd(units, t, limit, at) {
    //@ type limit nat
    //@ type at nat
    //@ ensures \result === charEnd(units, t, limit, at)
    if (at >= limit)
        return at;
    if (unitIn(units, limit, at) !== "\\")
        return nextIn(t, limit, at);
    return escapeEnd(units, limit, at);
}
/** Where the character literal at `at` ends, `'c'`, or with `withB` `'c'B`; `at` when none is there. */
function charLiteralEnd(units, t, limit, at, withB) {
    //@ type limit nat
    //@ type at nat
    //@ ensures \result === charLiteralEnd(units, t, limit, at, withB)
    if (unitIn(units, limit, at) !== "'")
        return at;
    const close = charEnd(units, t, limit, at + 1);
    if (at + 1 >= close || unitIn(units, limit, close) !== "'")
        return at;
    if (!withB)
        return close + 1;
    return unitIn(units, limit, close + 1) === "B" ? close + 2 : at;
}
/** A rule: where a comment `depth` deep, read from `at` on, closes, or `limit`; comments nest. */
function commentRule(units, t, limit, at, depth) {
    //@ type limit nat
    //@ type at nat
    //@ type depth nat
    //@ ensures \result === commentRule(units, t, limit, at, depth)
    //@ decreases limit - at
    if (at >= limit || depth === 0)
        return at;
    if (unitIn(units, limit, at) === "(" && unitIn(units, limit, at + 1) === "*")
        return commentRule(units, t, limit, at + 2, depth + 1);
    if (at < newlineEnd(units, t, limit, at))
        return commentRule(units, t, limit, newlineEnd(units, t, limit, at), depth);
    if (unitIn(units, limit, at) === "*" && unitIn(units, limit, at + 1) === ")")
        return commentRule(units, t, limit, at + 2, depth - 1);
    if (wideIn(t, limit, at))
        return commentRule(units, t, limit, at + 2, depth);
    return commentRule(units, t, limit, at + 1, depth);
}
/** Where the comment whose body starts at `at` ends: comments nest, and one F* never closes ends at `limit`. */
function commentEnd(units, t, limit, at) {
    //@ type limit nat
    //@ type at nat
    //@ ensures \result === commentRule(units, t, limit, at, 1)
    let scan = at;
    let depth = 1;
    while (scan < limit && depth > 0) {
        //@ invariant commentRule(units, t, limit, scan, depth) === commentRule(units, t, limit, at, 1)
        //@ decreases limit - scan
        if (unitIn(units, limit, scan) === "(" && unitIn(units, limit, scan + 1) === "*") {
            scan = scan + 2;
            depth = depth + 1;
        }
        else if (scan < newlineEnd(units, t, limit, scan)) {
            scan = newlineEnd(units, t, limit, scan);
        }
        else if (unitIn(units, limit, scan) === "*" && unitIn(units, limit, scan + 1) === ")") {
            scan = scan + 2;
            depth = depth - 1;
        }
        else {
            scan = wideIn(t, limit, scan) ? scan + 2 : scan + 1;
        }
    }
    return scan;
}
/**
 * A rule: where the body of a string read from `at` on ends, at its closing quote or at `limit`. A backslash before a line
 * break goes on over it, and an escape is read whole, so `\"` doesn't close the string.
 */
function bodyRule(units, t, limit, at) {
    //@ type limit nat
    //@ type at nat
    //@ ensures \result === bodyRule(units, t, limit, at)
    //@ decreases limit - at
    if (at >= limit || unitIn(units, limit, at) === "\"")
        return at;
    if (unitIn(units, limit, at) === "\\" && at + 1 < newlineEnd(units, t, limit, at + 1))
        return bodyRule(units, t, limit, newlineEnd(units, t, limit, at + 1));
    if (at < escapeEnd(units, limit, at))
        return bodyRule(units, t, limit, escapeEnd(units, limit, at));
    if (at < newlineEnd(units, t, limit, at))
        return bodyRule(units, t, limit, newlineEnd(units, t, limit, at));
    if (wideIn(t, limit, at))
        return bodyRule(units, t, limit, at + 2);
    return bodyRule(units, t, limit, at + 1);
}
/** Where the body of the string whose body starts at `at` ends: at its closing quote, or at `limit` when none closes it. */
function bodyEnd(units, t, limit, at) {
    //@ type limit nat
    //@ type at nat
    //@ ensures \result === bodyRule(units, t, limit, at)
    let scan = at;
    let going = at < limit && unitIn(units, limit, at) !== "\"";
    while (going) {
        //@ invariant going === (scan < limit && unitIn(units, limit, scan) !== "\"")
        //@ invariant bodyRule(units, t, limit, scan) === bodyRule(units, t, limit, at)
        //@ decreases limit - scan
        if (unitIn(units, limit, scan) === "\\" && scan + 1 < newlineEnd(units, t, limit, scan + 1)) {
            scan = newlineEnd(units, t, limit, scan + 1);
        }
        else if (scan < escapeEnd(units, limit, scan)) {
            scan = escapeEnd(units, limit, scan);
        }
        else if (scan < newlineEnd(units, t, limit, scan)) {
            scan = newlineEnd(units, t, limit, scan);
        }
        else {
            scan = wideIn(t, limit, scan) ? scan + 2 : scan + 1;
        }
        going = scan < limit && unitIn(units, limit, scan) !== "\"";
    }
    return scan;
}
/** Whether the character at `at` can go inside a double-backtick name: one before `limit` that is no backtick and no line break. */
function tickedAt(units, t, limit, at) {
    //@ type limit nat
    //@ type at nat
    //@ ensures \result === tickedAt(units, t, limit, at)
    return at < limit && unitIn(units, limit, at) !== "`" && !breakIn(t, limit, at);
}
/** A rule: where the characters of a double-backtick name read from `at` on stop, a backtick going in only before such a character. */
function tickRule(units, t, limit, at) {
    //@ type limit nat
    //@ type at nat
    //@ ensures \result === tickRule(units, t, limit, at)
    //@ decreases limit - at
    if (at >= limit)
        return at;
    if (tickedAt(units, t, limit, at)) {
        if (wideIn(t, limit, at))
            return tickRule(units, t, limit, at + 2);
        return tickRule(units, t, limit, at + 1);
    }
    if (unitIn(units, limit, at) === "`" && tickedAt(units, t, limit, at + 1)) {
        if (wideIn(t, limit, at + 1))
            return tickRule(units, t, limit, at + 3);
        return tickRule(units, t, limit, at + 2);
    }
    return at;
}
/** Where the characters of a double-backtick name read from `at` on stop. */
function tickStop(units, t, limit, at) {
    //@ type limit nat
    //@ type at nat
    //@ ensures \result === tickRule(units, t, limit, at)
    let scan = at;
    let going = at < limit && (tickedAt(units, t, limit, at) || (unitIn(units, limit, at) === "`" && tickedAt(units, t, limit, at + 1)));
    while (going) {
        //@ invariant going === (scan < limit && (tickedAt(units, t, limit, scan) || (unitIn(units, limit, scan) === "`" && tickedAt(units, t, limit, scan + 1))))
        //@ invariant tickRule(units, t, limit, scan) === tickRule(units, t, limit, at)
        //@ decreases limit - scan
        if (tickedAt(units, t, limit, scan)) {
            scan = wideIn(t, limit, scan) ? scan + 2 : scan + 1;
        }
        else {
            scan = wideIn(t, limit, scan + 1) ? scan + 3 : scan + 2;
        }
        going = scan < limit && (tickedAt(units, t, limit, scan) || (unitIn(units, limit, scan) === "`" && tickedAt(units, t, limit, scan + 1)));
    }
    return scan;
}
/** Where the double-backtick name ``…`` at `at` ends, whose stop `stop` is; `at` when none is there. */
function tickEnd(units, limit, at, stop) {
    //@ type limit nat
    //@ type at nat
    //@ type stop nat
    //@ ensures \result === tickEnd(units, limit, at, stop)
    if (at === lit(units, limit, at, "``"))
        return at;
    return at + 2 < stop && unitIn(units, limit, stop) === "`" && unitIn(units, limit, stop + 1) === "`" ? stop + 2 : at;
}
/** A rule: the first `//` from `at` on whose second `/` is before `end`, or `end`. */
function cutRule(units, at, end) {
    //@ type at nat
    //@ type end nat
    //@ ensures \result === cutRule(units, at, end)
    //@ decreases end - at
    if (at + 1 >= end)
        return end;
    if (unitIn(units, end, at) === "/" && unitIn(units, end, at + 1) === "/")
        return at;
    return cutRule(units, at + 1, end);
}
/** Where the token `[at, end)` stops: at its first `//`, which starts a line comment even inside an operator. */
function cut(units, at, end) {
    //@ type at nat
    //@ type end nat
    //@ ensures \result === cutRule(units, at, end)
    let scan = at;
    let going = at + 1 < end && !(unitIn(units, end, at) === "/" && unitIn(units, end, at + 1) === "/");
    while (going) {
        //@ invariant going === (scan + 1 < end && !(unitIn(units, end, scan) === "/" && unitIn(units, end, scan + 1) === "/"))
        //@ invariant cutRule(units, scan, end) === cutRule(units, at, end)
        //@ decreases end - scan
        scan = scan + 1;
        going = scan + 1 < end && !(unitIn(units, end, scan) === "/" && unitIn(units, end, scan + 1) === "/");
    }
    return scan + 1 < end ? scan : end;
}
/** A rule: the first ``` from `at` on in the whole of `units`, or its length. */
function closeRule(units, at) {
    //@ type at nat
    //@ ensures \result === closeRule(units, at)
    //@ decreases units.length - at
    if (at + 3 > units.length)
        return units.length;
    if (at < lit(units, units.length, at, "```"))
        return at;
    return closeRule(units, at + 1);
}
/** The first ``` from `at` on in the whole of `units`, or its length. */
function closeFrom(units, at) {
    //@ type at nat
    //@ ensures \result === closeRule(units, at)
    let scan = at;
    let going = at + 3 <= units.length && at === lit(units, units.length, at, "```");
    while (going) {
        //@ invariant going === (scan + 3 <= units.length && scan === lit(units, units.length, scan, "```"))
        //@ invariant closeRule(units, scan) === closeRule(units, at)
        //@ decreases units.length - scan
        scan = scan + 1;
        going = scan + 3 <= units.length && scan === lit(units, units.length, scan, "```");
    }
    return scan + 3 <= units.length ? scan : units.length;
}
/** The end of a number's suffix `s` after the integer that ends at `e`, `e` past `none`; `none` when it isn't there. */
function suffixAfter(units, limit, e, s, none) {
    //@ type limit nat
    //@ type e nat
    //@ type none nat
    //@ ensures \result === suffixAfter(units, limit, e, s, none)
    return litAfter(units, limit, e, s, none);
}
/** The same with a `u` or `U` before the suffix. */
function unsignedAfter(units, limit, e, s, none) {
    //@ type limit nat
    //@ type e nat
    //@ type none nat
    //@ ensures \result === unsignedAfter(units, limit, e, s, none)
    if (e <= none || !(unitIn(units, limit, e) === "u" || unitIn(units, limit, e) === "U"))
        return none;
    return litAfter(units, limit, e + 1, s, none);
}
/** The end of the suffix `s` after either integer, `j` decimal and `x` based (past `none` only when there is one). */
function intSuffix(units, limit, j, x, s, none) {
    //@ type limit nat
    //@ type j nat
    //@ type x nat
    //@ type none nat
    //@ ensures \result === intSuffix(units, limit, j, x, s, none)
    return maxOf(suffixAfter(units, limit, j, s, none), suffixAfter(units, limit, x, s, none));
}
/** The same with a `u` or `U` before the suffix. */
function intUnsigned(units, limit, j, x, s, none) {
    //@ type limit nat
    //@ type j nat
    //@ type x nat
    //@ type none nat
    //@ ensures \result === intUnsigned(units, limit, j, x, s, none)
    return maxOf(unsignedAfter(units, limit, j, s, none), unsignedAfter(units, limit, x, s, none));
}
/** Where the sign an exponent may take at `at` ends. */
function skipSign(units, limit, at) {
    //@ type limit nat
    //@ type at nat
    //@ ensures \result === skipSign(units, limit, at)
    return unitIn(units, limit, at) === "+" || unitIn(units, limit, at) === "-" ? at + 1 : at;
}
function isE(units, limit, at) {
    //@ type limit nat
    //@ type at nat
    //@ ensures \result === isE(units, limit, at)
    return unitIn(units, limit, at) === "e" || unitIn(units, limit, at) === "E";
}
/** A rule: where the based integer at `at` ends (`0x` and hex digits, `0o` and octal ones, `0b` and binary ones), or `at`. */
function basedRule(units, t, limit, at) {
    //@ type limit nat
    //@ type at nat
    //@ ensures \result === basedRule(units, t, limit, at)
    if (unitIn(units, limit, at) !== "0")
        return at;
    const c = unitIn(units, limit, at + 1);
    const kind = c === "x" || c === "X" ? K_HEX : c === "o" || c === "O" ? K_OCT : c === "b" || c === "B" ? K_BIN : K_LINE;
    if (kind === K_LINE)
        return at;
    return at + 2 < runRule(units, t, limit, at + 2, kind) ? runRule(units, t, limit, at + 2, kind) : at;
}
/** Where the based integer at `at` ends, or `at`. */
function basedEnd(units, t, limit, at) {
    //@ type limit nat
    //@ type at nat
    //@ ensures \result === basedRule(units, t, limit, at)
    if (unitIn(units, limit, at) !== "0")
        return at;
    const c = unitIn(units, limit, at + 1);
    const kind = c === "x" || c === "X" ? K_HEX : c === "o" || c === "O" ? K_OCT : c === "b" || c === "B" ? K_BIN : K_LINE;
    if (kind === K_LINE)
        return at;
    const digits = run(units, t, limit, at + 2, kind);
    return at + 2 < digits ? digits : at;
}
/** A rule: where the exponent at `k` ends (`e` or `E`, a sign, and one or more digits), or `none`. */
function exponentRule(units, t, limit, k, none) {
    //@ type limit nat
    //@ type k nat
    //@ type none nat
    //@ ensures \result === exponentRule(units, t, limit, k, none)
    if (!isE(units, limit, k))
        return none;
    const signEnd = skipSign(units, limit, k + 1);
    return signEnd < runRule(units, t, limit, signEnd, K_DIGIT) ? runRule(units, t, limit, signEnd, K_DIGIT) : none;
}
/** Where the exponent at `k` ends, or `none`. */
function exponentEnd(units, t, limit, k, none) {
    //@ type limit nat
    //@ type k nat
    //@ type none nat
    //@ ensures \result === exponentRule(units, t, limit, k, none)
    if (!isE(units, limit, k))
        return none;
    const signEnd = skipSign(units, limit, k + 1);
    const digits = run(units, t, limit, signEnd, K_DIGIT);
    return signEnd < digits ? digits : none;
}
/** Where an exponent's first digit at `k` ends, the shortest exponent F* rejects a name after, or `none`. */
function exponentStart(units, limit, k, none) {
    //@ type limit nat
    //@ type k nat
    //@ type none nat
    //@ ensures \result === exponentStart(units, limit, k, none)
    if (!isE(units, limit, k))
        return none;
    const signEnd = skipSign(units, limit, k + 1);
    return isDigitU(unitIn(units, limit, signEnd)) ? signEnd + 1 : none;
}
/** The end of the name's characters F* rejects after a number ending at `e`, `e` past `none`, or `none`. */
function badAfter(units, t, limit, e, none) {
    //@ type limit nat
    //@ type e nat
    //@ type none nat
    //@ ensures \result === badAfter(units, t, limit, e, none)
    return none < e && e < runRule(units, t, limit, e, K_IDENT) ? runRule(units, t, limit, e, K_IDENT) : none;
}
/** The same, read with the loop. */
function badEnd(units, t, limit, e, none) {
    //@ type limit nat
    //@ type e nat
    //@ type none nat
    //@ ensures \result === badAfter(units, t, limit, e, none)
    if (e <= none)
        return none;
    const name = run(units, t, limit, e, K_IDENT);
    return e < name ? name : none;
}
/**
 * The longest of F*'s number tokens at `at`, given where its runs end: `j` its decimal digits, `x` a based integer (or
 * `at`), `f` a fraction's digits after `j`'s `.` (or `at`), and `bad` the longest number followed by a name's
 * characters, which F* reads as one bad token (or `at`). An integer takes a suffix, and a fraction an `R`; F* reads no
 * other number with a fraction or an exponent as one token, unless a name's characters follow it.
 */
function numberPick(units, limit, at, j, x, f, bad) {
    //@ type limit nat
    //@ type at nat
    //@ type j nat
    //@ type x nat
    //@ type f nat
    //@ type bad nat
    //@ ensures \result === numberPick(units, limit, at, j, x, f, bad)
    const ints = maxOf(j, x);
    const y = maxOf(intUnsigned(units, limit, j, x, "y", at), intSuffix(units, limit, j, x, "z", at));
    const y2 = intSuffix(units, limit, j, x, "y", at);
    const s = maxOf(intUnsigned(units, limit, j, x, "s", at), intSuffix(units, limit, j, x, "s", at));
    const l = maxOf(intUnsigned(units, limit, j, x, "l", at), intSuffix(units, limit, j, x, "l", at));
    const bigL = maxOf(intUnsigned(units, limit, j, x, "L", at), intSuffix(units, limit, j, x, "L", at));
    const sz = intSuffix(units, limit, j, x, "sz", at);
    const real = at < f && unitIn(units, limit, f) === "R" ? f + 1 : at;
    return maxOf(maxOf(maxOf(ints, y), maxOf(y2, s)), maxOf(maxOf(l, bigL), maxOf(maxOf(sz, real), bad)));
}
/** A rule: where F*'s longest number token at `at` ends, or `at` when no digit is there. */
function numberRule(units, t, limit, at) {
    //@ type limit nat
    //@ type at nat
    //@ ensures \result === numberRule(units, t, limit, at)
    if (!isDigitU(unitIn(units, limit, at)))
        return at;
    const j = runRule(units, t, limit, at, K_DIGIT);
    const x = basedRule(units, t, limit, at);
    const f = unitIn(units, limit, j) === "." ? runRule(units, t, limit, j + 1, K_DIGIT) : at;
    const fe = maxOf(exponentRule(units, t, limit, j, at), at < f ? exponentRule(units, t, limit, f, at) : at);
    const xLF = litAfter(units, limit, x, "LF", at);
    const fMin = unitIn(units, limit, j) === "." ? j + 1 : at;
    const feMin = at < fMin ? maxOf(exponentStart(units, limit, j, at), exponentStart(units, limit, f, at)) : exponentStart(units, limit, j, at);
    const bad = maxOf(maxOf(maxOf(badAfter(units, t, limit, j, at), badAfter(units, t, limit, x, at)), maxOf(badAfter(units, t, limit, f, at), badAfter(units, t, limit, fe, at))), maxOf(badAfter(units, t, limit, xLF, at), maxOf(badAfter(units, t, limit, fMin, at), badAfter(units, t, limit, feMin, at))));
    return numberPick(units, limit, at, j, x, f, bad);
}
/** Where F*'s longest number token at `at` ends, or `at` when no digit is there. */
function numberEnd(units, t, limit, at) {
    //@ type limit nat
    //@ type at nat
    //@ ensures \result === numberRule(units, t, limit, at)
    if (!isDigitU(unitIn(units, limit, at)))
        return at;
    const j = run(units, t, limit, at, K_DIGIT);
    const x = basedEnd(units, t, limit, at);
    const f = unitIn(units, limit, j) === "." ? run(units, t, limit, j + 1, K_DIGIT) : at;
    const fe = maxOf(exponentEnd(units, t, limit, j, at), at < f ? exponentEnd(units, t, limit, f, at) : at);
    const xLF = litAfter(units, limit, x, "LF", at);
    const fMin = unitIn(units, limit, j) === "." ? j + 1 : at;
    const feMin = at < fMin ? maxOf(exponentStart(units, limit, j, at), exponentStart(units, limit, f, at)) : exponentStart(units, limit, j, at);
    const bad = maxOf(maxOf(maxOf(badEnd(units, t, limit, j, at), badEnd(units, t, limit, x, at)), maxOf(badEnd(units, t, limit, f, at), badEnd(units, t, limit, fe, at))), maxOf(badEnd(units, t, limit, xLF, at), maxOf(badEnd(units, t, limit, fMin, at), badEnd(units, t, limit, feMin, at))));
    return numberPick(units, limit, at, j, x, f, bad);
}
/** Where the name whose first character is at `at` ends. */
function nameRule(units, t, limit, at) {
    //@ type limit nat
    //@ type at nat
    //@ ensures \result === nameRule(units, t, limit, at)
    return runRule(units, t, limit, nextIn(t, limit, at), K_IDENT);
}
/** The runs the choice of a token at `at` reads, as rules. */
function scansRule(units, t, limit, at) {
    //@ type limit nat
    //@ type at nat
    //@ ensures \result === scansRule(units, t, limit, at)
    return {
        white: runRule(units, t, limit, at, K_WHITE),
        ident: flagIn(t.identStart, limit, at) || flagIn(t.ctorStart, limit, at) ? nameRule(units, t, limit, at) : at,
        block: at < lit(units, limit, at, "```") && flagIn(t.identStart, limit, at + 3) ? nameRule(units, t, limit, at + 3) : at,
        lang: at < lit(units, limit, at, "#lang-") && flagIn(t.identStart, limit, at + 6) ? nameRule(units, t, limit, at + 6) : at,
        number: numberRule(units, t, limit, at),
        op1: runRule(units, t, limit, at + 1, K_OP),
        op2: runRule(units, t, limit, at + 2, K_OP),
        op3: runRule(units, t, limit, at + 3, K_OP),
        op5: runRule(units, t, limit, at + 5, K_OP),
        op6: runRule(units, t, limit, at + 6, K_OP),
        sym1: runRule(units, t, limit, at + 1, K_SYMBOL),
        sym2: runRule(units, t, limit, at + 2, K_SYMBOL),
        sym3: runRule(units, t, limit, at + 3, K_SYMBOL),
        tick: tickEnd(units, limit, at, at < lit(units, limit, at, "``") ? tickRule(units, t, limit, at + 2) : at),
    };
}
/** Where the name whose first character is at `at` ends. */
function nameEnd(units, t, limit, at) {
    //@ type limit nat
    //@ type at nat
    //@ ensures \result === nameRule(units, t, limit, at)
    return run(units, t, limit, nextIn(t, limit, at), K_IDENT);
}
/** The runs the choice of a token at `at` reads. */
function scans(units, t, limit, at) {
    //@ type limit nat
    //@ type at nat
    //@ ensures \result === scansRule(units, t, limit, at)
    const white = run(units, t, limit, at, K_WHITE);
    const ident = flagIn(t.identStart, limit, at) || flagIn(t.ctorStart, limit, at) ? nameEnd(units, t, limit, at) : at;
    const block = at < lit(units, limit, at, "```") && flagIn(t.identStart, limit, at + 3) ? nameEnd(units, t, limit, at + 3) : at;
    const lang = at < lit(units, limit, at, "#lang-") && flagIn(t.identStart, limit, at + 6) ? nameEnd(units, t, limit, at + 6) : at;
    const number = numberEnd(units, t, limit, at);
    const op1 = run(units, t, limit, at + 1, K_OP);
    const op2 = run(units, t, limit, at + 2, K_OP);
    const op3 = run(units, t, limit, at + 3, K_OP);
    const op5 = run(units, t, limit, at + 5, K_OP);
    const op6 = run(units, t, limit, at + 6, K_OP);
    const sym1 = run(units, t, limit, at + 1, K_SYMBOL);
    const sym2 = run(units, t, limit, at + 2, K_SYMBOL);
    const sym3 = run(units, t, limit, at + 3, K_SYMBOL);
    const stop = at < lit(units, limit, at, "``") ? tickStop(units, t, limit, at + 2) : at;
    return { white, ident, block, lang, number, op1, op2, op3, op5, op6, sym1, sym2, sym3, tick: tickEnd(units, limit, at, stop) };
}
/** `best`, or the token of kind `rule` ending at `e` when it is longer. */
function better(best, rule, e) {
    //@ type e nat
    //@ ensures \result === better(best, rule, e)
    return e > best.end ? { rule: rule, end: e } : best;
}
/** `best`, or a keyword `kw` at `at` followed by the operator characters that end at `ops`, when that is longer. */
function keyword(units, limit, best, at, kw, ops) {
    //@ type limit nat
    //@ type at nat
    //@ type ops nat
    //@ ensures \result === keyword(units, limit, best, at, kw, ops)
    return at < lit(units, limit, at, kw) && ops > lit(units, limit, at, kw) ? better(best, R_KEYWORD, ops) : best;
}
/** `best`, or the fixed token `s` of kind `rule` at `at`, when that is longer. */
function token(units, limit, best, at, rule, s) {
    //@ type limit nat
    //@ type at nat
    //@ ensures \result === token(units, limit, best, at, rule, s)
    return better(best, rule, lit(units, limit, at, s));
}
/** The tokens starting with `%`, in F*'s order. */
function pickPercent(units, limit, at, sc) {
    //@ type limit nat
    //@ type at nat
    //@ ensures \result === pickPercent(units, limit, at, sc)
    const p0 = { rule: R_ANY, end: at };
    const p1 = token(units, limit, token(units, limit, p0, at, R_EARLY, "%splice"), at, R_EARLY, "%splice_t");
    return better(token(units, limit, p1, at, R_CODE, "%["), R_OPERATOR, sc.sym1);
}
/** The tokens starting with a backtick, in F*'s order. */
function pickBacktick(units, limit, at, sc) {
    //@ type limit nat
    //@ type at nat
    //@ ensures \result === pickBacktick(units, limit, at, sc)
    const p0 = { rule: R_ANY, end: at };
    const p1 = token(units, limit, token(units, limit, token(units, limit, p0, at, R_EARLY, "`%"), at, R_EARLY, "`#"), at, R_EARLY, "`@");
    return better(better(better(p1, R_BLOCK, sc.block), R_CODE, at + 1), R_BACKTICK, sc.tick);
}
/** The tokens starting with `#`, in F*'s order. */
function pickHash(units, limit, at, sc) {
    //@ type limit nat
    //@ type at nat
    //@ ensures \result === pickHash(units, limit, at, sc)
    const p0 = { rule: R_ANY, end: at };
    const p1 = token(units, limit, token(units, limit, token(units, limit, p0, at, R_EARLY, "#show-options"), at, R_EARLY, "#set-options"), at, R_EARLY, "#reset-options");
    const p2 = token(units, limit, token(units, limit, token(units, limit, p1, at, R_EARLY, "#push-options"), at, R_EARLY, "#pop-options"), at, R_EARLY, "#restart-solver");
    const p3 = token(units, limit, token(units, limit, token(units, limit, p2, at, R_EARLY, "#print-effects-graph"), at, R_EARLY, "#check"), at, R_EARLY, "#eval");
    return token(units, limit, better(p3, R_LANG, sc.lang), at, R_CODE, "#");
}
/** The tokens starting with a letter, `_` or `'`: keywords with operators after them, fixed tokens, names and capitalized names. */
function pickWord(units, t, limit, at, sc) {
    //@ type limit nat
    //@ type at nat
    //@ ensures \result === pickWord(units, t, limit, at, sc)
    const p0 = { rule: R_ANY, end: at };
    const p1 = token(units, limit, p0, at, R_EARLY, "seq![");
    const p2 = token(units, limit, token(units, limit, token(units, limit, p1, at, R_CODE, "__SOURCE_FILE__"), at, R_CODE, "__LINE__"), at, R_CODE, "__FILELINE__");
    const p3 = better(better(p2, R_CODE, charLiteralEnd(units, t, limit, at, false)), R_CODE, charLiteralEnd(units, t, limit, at, true));
    const p4 = keyword(units, limit, keyword(units, limit, keyword(units, limit, p3, at, "match", sc.op5), at, "if", sc.op2), at, "let", sc.op3);
    const p5 = keyword(units, limit, keyword(units, limit, keyword(units, limit, p4, at, "exists", sc.op6), at, "forall", sc.op6), at, "and", sc.op3);
    const ident = flagIn(t.identStart, limit, at) ? sc.ident : at;
    const name = flagIn(t.ctorStart, limit, at) ? sc.ident : at;
    return token(units, limit, token(units, limit, better(better(p5, R_IDENT, ident), R_NAME, name), at, R_CODE, "u#"), at, R_CODE, "returns$");
}
/** The tokens starting with a character beyond ASCII: white space, a line break, `∃` or `∀` and operators, names and math symbols. */
function pickWide(t, limit, at, sc, newline) {
    //@ type limit nat
    //@ type at nat
    //@ type newline nat
    //@ ensures \result === pickWide(t, limit, at, sc, newline)
    const p0 = { rule: R_ANY, end: at };
    const p1 = better(better(p0, R_WHITE, sc.white), R_WHITE, newline);
    const p2 = flagIn(t.quant, limit, at) && sc.op1 > at + 1 ? better(p1, R_KEYWORD, sc.op1) : p1;
    const ident = flagIn(t.identStart, limit, at) ? sc.ident : at;
    const name = flagIn(t.ctorStart, limit, at) ? sc.ident : at;
    return better(better(better(p2, R_IDENT, ident), R_NAME, name), R_CODE, flagIn(t.math, limit, at) ? nextIn(t, limit, at) : at);
}
/** The tokens starting with `;`, `(`, `/`, `"`, `<`, `|` or `.`. */
function pickPunctuation(units, limit, at, sc, u) {
    //@ type limit nat
    //@ type at nat
    //@ ensures \result === pickPunctuation(units, limit, at, sc, u)
    const p0 = { rule: R_ANY, end: at };
    if (u === ";")
        return token(units, limit, token(units, limit, sc.op1 > at + 1 ? better(p0, R_KEYWORD, sc.op1) : p0, at, R_CODE, ";;"), at, R_CODE, ";");
    if (u === "(")
        return token(units, limit, token(units, limit, token(units, limit, token(units, limit, p0, at, R_COMMENT, "(*"), at, R_CODE, "(|"), at, R_CODE, "()"), at, R_CODE, "(");
    if (u === "/")
        return better(token(units, limit, token(units, limit, token(units, limit, p0, at, R_IN_FSTAR, "// IN F*:"), at, R_LINE_COMMENT, "//"), at, R_CODE, "/\\"), R_OPERATOR, sc.sym1);
    if (u === "\"")
        return better(p0, R_STRING, at + 1);
    if (u === "<") {
        const lt = token(units, limit, token(units, limit, token(units, limit, token(units, limit, token(units, limit, p0, at, R_CODE, "<|"), at, R_CODE, "<:"), at, R_CODE, "<@"), at, R_CODE, "<--"), at, R_CODE, "<-");
        return better(better(token(units, limit, lt, at, R_CODE, "<==>"), R_CODE, at + 1), R_OPERATOR, sc.sym1);
    }
    if (u === "|") {
        const bar = token(units, limit, token(units, limit, token(units, limit, token(units, limit, token(units, limit, p0, at, R_CODE, "|>"), at, R_CODE, "|)"), at, R_CODE, "|>"), at, R_CODE, "|]"), at, R_CODE, "|}");
        const arrow = at < lit(units, limit, at, "|->") ? sc.sym3 : at;
        return better(better(token(units, limit, bar, at, R_CODE, "|"), R_OPERATOR, arrow), R_OPERATOR, sc.sym1);
    }
    const dot = token(units, limit, token(units, limit, token(units, limit, token(units, limit, token(units, limit, p0, at, R_CODE, ".."), at, R_CODE, "."), at, R_CODE, ".[|"), at, R_CODE, ".["), at, R_CODE, ".(|");
    const mixfix = token(units, limit, token(units, limit, token(units, limit, token(units, limit, token(units, limit, dot, at, R_CODE, ".("), at, R_CODE, ".[]<-"), at, R_CODE, ".()<-"), at, R_CODE, ".(||)<-"), at, R_CODE, ".[||]<-");
    return token(units, limit, token(units, limit, token(units, limit, token(units, limit, mixfix, at, R_CODE, ".[]"), at, R_CODE, ".()"), at, R_CODE, ".(||)"), at, R_CODE, ".[||]");
}
/**
 * The tokens starting with any other character, in F*'s order: for ASCII, operator tokens, then operators of symbol
 * characters; beyond ASCII, as `pickWide` says.
 */
function pickOperator(units, t, limit, at, sc, u, newline) {
    //@ type limit nat
    //@ type at nat
    //@ type newline nat
    //@ ensures \result === pickOperator(units, t, limit, at, sc, u, newline)
    const p0 = { rule: R_ANY, end: at };
    if (u === "~")
        return better(token(units, limit, token(units, limit, p0, at, R_CODE, "~"), at, R_CODE, "~>"), R_OPERATOR, sc.sym1);
    if (u === "-")
        return better(token(units, limit, token(units, limit, p0, at, R_CODE, "-"), at, R_CODE, "->"), R_OPERATOR, sc.sym1);
    if (u === "\\")
        return token(units, limit, p0, at, R_CODE, "\\/");
    if (u === "$")
        return better(token(units, limit, token(units, limit, p0, at, R_CODE, "$:"), at, R_CODE, "$"), R_OPERATOR, sc.sym1);
    if (u === "?")
        return better(token(units, limit, token(units, limit, p0, at, R_CODE, "?."), at, R_CODE, "?"), R_OPERATOR, sc.sym1);
    if (u === "{")
        return token(units, limit, token(units, limit, token(units, limit, token(units, limit, p0, at, R_CODE, "{:pattern"), at, R_CODE, "{:well-founded"), at, R_CODE, "{|"), at, R_CODE, "{");
    if (u === ":")
        return token(units, limit, token(units, limit, token(units, limit, p0, at, R_CODE, ":"), at, R_CODE, "::"), at, R_CODE, ":=");
    if (u === "=")
        return better(token(units, limit, token(units, limit, p0, at, R_CODE, "="), at, R_CODE, "==>"), R_OPERATOR, sc.sym1);
    if (u === "!")
        return better(token(units, limit, p0, at, R_CODE, "!{"), R_OPERATOR, sc.sym1);
    if (u === "[")
        return token(units, limit, token(units, limit, token(units, limit, token(units, limit, token(units, limit, p0, at, R_CODE, "[@@@"), at, R_CODE, "[@@"), at, R_CODE, "[@"), at, R_CODE, "[|"), at, R_CODE, "[");
    if (u === "]" || u === ")" || u === "," || u === "}")
        return token(units, limit, p0, at, R_CODE, u);
    if (u === "&")
        return better(token(units, limit, p0, at, R_CODE, "&"), R_OPERATOR, sc.sym1);
    if (u === "@" || u === "^" || u === "+")
        return better(p0, R_OPERATOR, sc.sym1);
    if (u === "*")
        return better(better(p0, R_OPERATOR, at < lit(units, limit, at, "**") ? sc.sym2 : at), R_OPERATOR, sc.sym1);
    if (u === ">")
        return better(p0, R_GREATER, sc.sym1);
    return pickWide(t, limit, at, sc, newline);
}
/** F*'s choice of token at `at`, given the runs from there: the longest match among its rules, a tie going to the earlier rule. */
function choose(units, t, limit, at, sc) {
    //@ type limit nat
    //@ type at nat
    //@ ensures \result === choose(units, t, limit, at, sc)
    const u = unitIn(units, limit, at);
    const newline = newlineEnd(units, t, limit, at);
    if (flagIn(t.white, limit, at))
        return { rule: R_WHITE, end: sc.white };
    if (breakIn(t, limit, at))
        return { rule: R_WHITE, end: newline };
    if (u === "%")
        return pickPercent(units, limit, at, sc);
    if (u === "`")
        return pickBacktick(units, limit, at, sc);
    if (u === "#")
        return pickHash(units, limit, at, sc);
    if (isDigitU(u))
        return { rule: R_CODE, end: sc.number };
    if (flagIn(t.identStart, limit, at) || flagIn(t.ctorStart, limit, at))
        return pickWord(units, t, limit, at, sc);
    if (u === ";" || u === "(" || u === "/" || u === "\"" || u === "<" || u === "|" || u === ".")
        return pickPunctuation(units, limit, at, sc, u);
    return pickOperator(units, t, limit, at, sc, u, newline);
}
/**
 * The mark a token of kind `rule` starts with: `p` for a pragma that sets options (`isOption`), `c` for a fixed token or
 * a literal, `i` a name, `n` a capitalized name, `b` a double-backtick name, `e` another early token, `k` a block's
 * fence, `l` a `#lang-` line, `w` a keyword with operator characters after it, `g` an operator after `>`, `o` another
 * operator, and `a` a character no rule takes.
 */
function tokenLetter(rule, isOption) {
    //@ ensures \result === tokenLetter(rule, isOption)
    if (rule === R_EARLY)
        return isOption ? "p" : "e";
    if (rule === R_CODE)
        return "c";
    if (rule === R_IDENT)
        return "i";
    if (rule === R_NAME)
        return "n";
    if (rule === R_BACKTICK)
        return "b";
    if (rule === R_BLOCK)
        return "k";
    if (rule === R_LANG)
        return "l";
    if (rule === R_KEYWORD)
        return "w";
    if (rule === R_GREATER)
        return "g";
    if (rule === R_OPERATOR)
        return "o";
    return "a";
}
/** Whether the early token `[at, end)` is a pragma that sets options, whose string F* reads as them. */
function isOptionPragma(units, limit, at, end) {
    //@ type limit nat
    //@ type at nat
    //@ type end nat
    //@ ensures \result === isOptionPragma(units, limit, at, end)
    return end === lit(units, limit, at, "#set-options") || end === lit(units, limit, at, "#reset-options") || end === lit(units, limit, at, "#push-options");
}
/** The step a token, ending at `end` (past `at`), takes when F* reads it as code or white space, from its kind `rule`. */
function tokenStep(units, limit, at, end, rule, pending, body) {
    //@ type limit nat
    //@ type at nat
    //@ type end nat
    //@ type body nat
    //@ ensures \result === tokenStep(units, limit, at, end, rule, pending, body)
    if (rule === R_WHITE || rule === R_IN_FSTAR)
        return { next: end, limit: limit, pending: pending, part: fillRule(" ", at, end) };
    if (rule === R_STRING) {
        const closed = body < limit;
        return { next: closed ? body + 1 : body, limit: limit, pending: false, part: (pending ? "v" : "s") + fillRule("*", end, body) + (closed ? "-" : "") };
    }
    const option = rule === R_EARLY && isOptionPragma(units, limit, at, end);
    return { next: end, limit: limit, pending: option, part: tokenLetter(rule, option) + fillRule("-", at + 1, end) };
}
/**
 * A rule: the step from `at`, reading up to `limit`, with `pending` saying whether a pragma that sets options waits for
 * its string. At a fenced block's close (`at` at `limit`, before the end), it is the close; otherwise F*'s token there.
 * A comment, a line comment, and an operator cut at a `//`, are blanked to their end. A ``` block's fence makes `limit`
 * its close, so its body is read as a text of its own; a string is marked to its closing quote, its body blanked.
 */
function stepRule(units, t, at, limit, pending) {
    //@ type at nat
    //@ type limit nat
    //@ ensures \result === stepRule(units, t, at, limit, pending)
    if (at >= limit)
        return { next: at + 3, limit: units.length, pending: false, part: "k--" };
    const pick = choose(units, t, limit, at, scansRule(units, t, limit, at));
    const tokenEnd = pick.end > at ? pick.end : nextIn(t, limit, at);
    if (pick.rule === R_COMMENT) {
        const close = commentRule(units, t, limit, tokenEnd, 1);
        return { next: close, limit: limit, pending: pending, part: fillRule("#", at, close) };
    }
    const stop = pick.rule === R_OPERATOR || pick.rule === R_KEYWORD ? cutRule(units, at, tokenEnd) : pick.rule === R_GREATER ? cutRule(units, at + 1, tokenEnd) : tokenEnd;
    if (pick.rule === R_LINE_COMMENT || at === stop) {
        const line = at < runRule(units, t, limit, at, K_LINE) ? runRule(units, t, limit, at, K_LINE) : at + 1;
        return { next: line, limit: limit, pending: pending, part: fillRule("#", at, line) };
    }
    if (pick.rule === R_BLOCK)
        return { next: tokenEnd, limit: closeRule(units, tokenEnd), pending: false, part: "k" + fillRule("-", at + 1, tokenEnd) };
    return tokenStep(units, limit, at, stop, pick.rule, pending, pick.rule === R_STRING ? bodyRule(units, t, limit, tokenEnd) : tokenEnd);
}
/** `tokenStep`, with a string's body read with the loop and the marks filled with it. */
function tokenSteps(units, t, limit, at, stop, rule, pending, end) {
    //@ type limit nat
    //@ type at nat
    //@ type stop nat
    //@ type end nat
    //@ ensures \result === tokenStep(units, limit, at, stop, rule, pending, rule === R_STRING ? bodyRule(units, t, limit, end) : end)
    if (rule === R_WHITE || rule === R_IN_FSTAR)
        return { next: stop, limit: limit, pending: pending, part: fill(" ", at, stop) };
    if (rule === R_STRING) {
        const body = bodyEnd(units, t, limit, end);
        const closed = limit > body;
        return { next: closed ? body + 1 : body, limit: limit, pending: false, part: (pending ? "v" : "s") + fill("*", stop, body) + (closed ? "-" : "") };
    }
    const option = rule === R_EARLY && isOptionPragma(units, limit, at, stop);
    return { next: stop, limit: limit, pending: option, part: tokenLetter(rule, option) + fill("-", at + 1, stop) };
}
/** The step from `at`, as `stepRule` says. */
function step(units, t, at, limit, pending) {
    //@ type at nat
    //@ type limit nat
    // The step rule blanks a comment to its close, nested ones included, and a string's body to its closing quote, and marks any other token F* reads as code
    //@ ensures \result === stepRule(units, t, at, limit, pending)
    if (at >= limit)
        return { next: at + 3, limit: units.length, pending: false, part: "k--" };
    const pick = choose(units, t, limit, at, scans(units, t, limit, at));
    const tokenEnd = pick.end > at ? pick.end : nextIn(t, limit, at);
    if (pick.rule === R_COMMENT) {
        const close = commentEnd(units, t, limit, tokenEnd);
        return { next: close, limit: limit, pending: pending, part: fill("#", at, close) };
    }
    let stop = tokenEnd;
    if (pick.rule === R_OPERATOR || pick.rule === R_KEYWORD) {
        stop = cut(units, at, tokenEnd);
    }
    else if (pick.rule === R_GREATER) {
        stop = cut(units, at + 1, tokenEnd);
    }
    if (pick.rule === R_LINE_COMMENT || at === stop) {
        const lineEnd = run(units, t, limit, at, K_LINE);
        const line = at < lineEnd ? lineEnd : at + 1;
        return { next: line, limit: limit, pending: pending, part: fill("#", at, line) };
    }
    if (pick.rule === R_BLOCK)
        return { next: tokenEnd, limit: closeFrom(units, tokenEnd), pending: false, part: "k" + fill("-", at + 1, tokenEnd) };
    return tokenSteps(units, t, limit, at, stop, pick.rule, pending, tokenEnd);
}
/** A rule: the marks of `units` from `at` on, as the steps from there read them (see `fstarMarks`). */
function marksFrom(units, t, at, limit, pending) {
    //@ type at nat
    //@ type limit nat
    //@ ensures \result === marksFrom(units, t, at, limit, pending)
    //@ decreases units.length - at
    if (at >= units.length)
        return "";
    if (at >= stepRule(units, t, at, limit, pending).next)
        return "";
    return stepRule(units, t, at, limit, pending).part
        + marksFrom(units, t, stepRule(units, t, at, limit, pending).next, stepRule(units, t, at, limit, pending).limit, stepRule(units, t, at, limit, pending).pending);
}
/**
 * The marks of `units`, one for each unit, as F*'s lexer reads them from the start: a space for white space and for the
 * `// IN F*:` F* reads as white space, `#` for a comment's unit, `*` for a string body's, a letter for the first unit of
 * each token F* reads as code (`p` a pragma that sets options and `v` its string; see `tokenLetter` for the others), and
 * `-` for each of a token's other units.
 */
function fstarMarks(units, t) {
    // The F* lexer rule marks the text a token at a time from its start, taking F*'s longest match each time, as the recursive reader does
    //@ ensures \result === marksFrom(units, t, 0, units.length, false)
    let marks = "";
    let at = 0;
    let limit = units.length;
    let pending = false;
    while (at < units.length) {
        //@ invariant marks + marksFrom(units, t, at, limit, pending) === marksFrom(units, t, 0, units.length, false)
        //@ decreases units.length - at
        const next = step(units, t, at, limit, pending);
        marks = marks + next.part;
        at = next.next;
        limit = next.limit;
        pending = next.pending;
    }
    return marks;
}
// The examples: the marks of short texts, with the tables fstar-lexer.ts reads for them, each proved from `fstarMarks`'s
// contract alone (fstar-lexer-rules.proof.lean) and each run in Node by fstar-lexer-rules.test.ts, whose refuted
// examples claim a wrong answer from each and must not prove.
// pdd_spot: a comment nested in another closes only where the outer one closes, and the name after it is code.
//@ ensures \result === "########i"
function spotNestedCommentMarks() {
    return fstarMarks("(*(**)*)x", { identStart: "000000001", identChar: "000000001", ctorStart: "000000000", white: "000000000", lineBreak: "000000000", math: "000000000", quant: "000000000", wide: "000000000" });
}
// pdd_spot: a `(*` inside a string opens no comment: the string's quotes are a token, its body is blanked, and the name after it is code.
//@ ensures \result === "s***-i"
function spotStringHidesComment() {
    return fstarMarks("\"a(*\"x", { identStart: "010001", identChar: "010001", ctorStart: "000000", white: "000000", lineBreak: "000000", math: "000000", quant: "000000", wide: "000000" });
}
// pdd_spot: a line comment is blanked up to its line feed, which stays as white space, and the next line is code again.
//@ ensures \result === "i### i"
function spotLineCommentKeepsLineFeed() {
    return fstarMarks("x//a\ny", { identStart: "100101", identChar: "100101", ctorStart: "000000", white: "000000", lineBreak: "000010", math: "000000", quant: "000000", wide: "000000" });
}
// pdd_spot: `.(*` is the operator `.(` and then `*`, as F* takes the longest token first, so no comment starts there.
//@ ensures \result === "ic-oi"
function spotDotParenIsNoComment() {
    return fstarMarks("x.(*y", { identStart: "10001", identChar: "10001", ctorStart: "00000", white: "00000", lineBreak: "00000", math: "00000", quant: "00000", wide: "00000" });
}
// pdd_spot: a comment F* never closes runs to the end of the text.
//@ ensures \result === "i ###########"
function spotUnclosedCommentToEnd() {
    return fstarMarks("x (* unclosed", { identStart: "1000011111111", identChar: "1000011111111", ctorStart: "0000000000000", white: "0100100000000", lineBreak: "0000000000000", math: "0000000000000", quant: "0000000000000", wide: "0000000000000" });
}
// pdd_spot: a binary number's digits are 0 and 1 alone, so an & after 0b is a token of its own.
//@ ensures \result === "c-c"
function spotBinaryDigitsOnly() {
    return fstarMarks("0b&", { identStart: "010", identChar: "110", ctorStart: "000", white: "000", lineBreak: "000", math: "000", quant: "000", wide: "000" });
}
// pdd_spot: a character literal holds a \u escape of four hex digits, and a B after it is part of it.
//@ ensures \result === "c--------"
function spotUnicodeEscapeChar() {
    return fstarMarks("'\\u00e9'B", { identStart: "101001010", identChar: "101111111", ctorStart: "000000001", white: "000000000", lineBreak: "000000000", math: "000000000", quant: "000000000", wide: "000000000" });
}
// pdd_spot: a \u with a character other than a hex digit among its four is no escape, so no character literal starts at its quote.
//@ ensures \result === "iai-----"
function spotBrokenUnicodeEscapeNoChar() {
    return fstarMarks("'\\u12z4'", { identStart: "10100101", identChar: "10111111", ctorStart: "00000000", white: "00000000", lineBreak: "00000000", math: "00000000", quant: "00000000", wide: "00000000" });
}
return { marksFrom, fstarMarks, spotNestedCommentMarks, spotStringHidesComment, spotLineCommentKeepsLineFeed, spotDotParenIsNoComment, spotUnclosedCommentToEnd, spotBinaryDigitsOnly, spotUnicodeEscapeChar, spotBrokenUnicodeEscapeNoChar };
})();

// backends/fstar-kit/fstar-scan-rules.ts
const module_backends_fstar_kit_fstar_scan_rules = (() => {
/**
 * The F* source scan's mark rules: which names, pragma options and lines the scan marks in what fstar-lexer.ts read as
 * F*'s code, and on which line a mark goes. The lexer finds the tokens, the pragmas and the text with comments and
 * strings blanked; report.ts's scan hands each of them to these rules. The readers above some of the functions are their
 * specification, which runs only in this file's proofs and tests. JavaScript counts a text in UTF-16 code units and the
 * proof counts it in code points; the rules come out the same either way, since every character they compare is in the
 * BMP and neither half of a surrogate pair is one of them.
 */
/** Whether `name` is an escape hatch's name: Prims' admits and coercions, the admitting attributes, the tactics' admits and Pulse's. */
function isEscapeName(name) {
    // The F* escape scan counts a name as an escape hatch exactly when it is one of the escape names.
    //@ ensures \result <==> (name === "admit" || name === "admitted" || name === "admit_termination" || name === "admit1" || name === "admit_all" || name === "admit_dump" || name === "admit_dump_t" || name === "tadmit" || name === "tadmit_t" || name === "magic" || name === "unsafe_coerce" || name === "_assume" || name === "assume" || name === "assume_" || name === "stt_admit" || name === "as_atomic")
    return name === "admit" || name === "admitted" || name === "admit_termination" || name === "admit1" || name === "admit_all" || name === "admit_dump" || name === "admit_dump_t" || name === "tadmit" || name === "tadmit_t" || name === "magic" || name === "unsafe_coerce" || name === "_assume" || name === "assume" || name === "assume_" || name === "stt_admit" || name === "as_atomic";
}
/** Whether `name` hands the solver options of its own from inside a module. */
function isSolverOverride(name) {
    // The F* escape scan counts a name as setting solver options from inside a module exactly when it is one of the solver override names.
    //@ ensures \result <==> (name === "check_with" || name === "set_vconfig" || name === "z3smtopt" || name === "z3cliopt" || name === "set_options")
    return name === "check_with" || name === "set_vconfig" || name === "z3smtopt" || name === "z3cliopt" || name === "set_options";
}
/** Whether `option`, an option's name without its dashes, only tunes the solver or unfolding and admits nothing. */
function isHarmlessOption(option) {
    // The F* escape scan marks every option name a pragma's option string holds but the solver tuning options.
    //@ ensures \result <==> (option === "z3rlimit" || option === "z3rlimit_factor" || option === "z3seed" || option === "fuel" || option === "ifuel" || option === "initial_fuel" || option === "max_fuel" || option === "initial_ifuel" || option === "max_ifuel" || option === "z3refresh" || option === "split_queries")
    return option === "z3rlimit" || option === "z3rlimit_factor" || option === "z3seed" || option === "fuel" || option === "ifuel" || option === "initial_fuel" || option === "max_fuel" || option === "initial_ifuel" || option === "max_ifuel" || option === "z3refresh" || option === "split_queries";
}
/** Whether `c` is one ASCII letter, digit or underscore: what `\w` matches. */
//@ pure
function isWordChar(c) {
    // Note: the call is the function itself, which the proofs of the loops that call it rely on.
    //@ ensures \result === isWordChar(c)
    return c.length === 1 && ((c >= "a" && c <= "z") || (c >= "A" && c <= "Z") || (c >= "0" && c <= "9") || c === "_");
}
/** Whether `c` is a character JavaScript's `\s` matches: its white space and line ends. */
//@ pure
function isSpace(c) {
    // Note: the call is the function itself, which the proofs of the loops that call it rely on.
    //@ ensures \result === isSpace(c)
    return c === "\t" || c === "\n" || c === "\u000b" || c === "\u000c" || c === "\r" || c === " " || c === "\u00a0" || c === "\u1680" || (c.length === 1 && c >= "\u2000" && c <= "\u200a") || c === "\u2028" || c === "\u2029" || c === "\u202f" || c === "\u205f" || c === "\u3000" || c === "\ufeff";
}
/** Whether `c` makes a line read differently from how it renders: a bidirectional control, or a white space character outside ASCII. */
//@ pure
function isHiddenChar(c) {
    // Note: the call is the function itself, which the proofs of the loops that call it rely on.
    //@ ensures \result === isHiddenChar(c)
    return c === "\u061c" || c === "\u200e" || c === "\u200f" || (c.length === 1 && c >= "\u202a" && c <= "\u202e") || (c.length === 1 && c >= "\u2066" && c <= "\u2069") || c === "\u0085" || c === "\u00a0" || c === "\u1680" || (c.length === 1 && c >= "\u2000" && c <= "\u200a") || c === "\u2028" || c === "\u2029" || c === "\u202f" || c === "\u205f" || c === "\u3000" || c === "\ufeff";
}
/**
 * How the pragma reader reads `text` from its character `k` on, with `names` read so far: when `inWord`, it is inside a
 * name that starts at `start`, which the first character that isn't a word character ends; otherwise a name starts
 * after each `--` that a word character follows.
 */
function optionsFrom(text, k, names, start, inWord) {
    //@ type k nat
    //@ type start nat
    //@ decreases text.length - k
    if (k >= text.length)
        return inWord ? [...names, text.slice(start, text.length)] : names;
    if (inWord && isWordChar(text.slice(k, k + 1)))
        return optionsFrom(text, k + 1, names, start, true);
    const read = inWord ? [...names, text.slice(start, k)] : names;
    if (text.slice(k, k + 2) === "--" && isWordChar(text.slice(k + 2, k + 3)))
        return optionsFrom(text, k + 3, read, k + 2, true);
    return optionsFrom(text, k + 1, read, start, false);
}
/** The option names in `text`, a pragma's option string, in order: the word characters after each `--`. */
function optionNames(text) {
    //@ type k nat
    //@ type start nat
    // The F* pragma reader reads as an option name the word characters after each -- in a pragma's option string that a word character follows, in order.
    //@ ensures \result === optionsFrom(text, 0, [], 0, false)
    const names = [];
    let k = 0;
    let start = 0;
    let inWord = false;
    while (k < text.length) {
        //@ invariant k <= text.length
        //@ invariant optionsFrom(text, k, names, start, inWord) === optionsFrom(text, 0, [], 0, false)
        //@ decreases text.length - k
        if (inWord && isWordChar(text.slice(k, k + 1))) {
            k = k + 1;
        }
        else {
            if (inWord)
                names.push(text.slice(start, k));
            if (text.slice(k, k + 2) === "--" && isWordChar(text.slice(k + 2, k + 3))) {
                start = k + 2;
                inWord = true;
                k = k + 3;
            }
            else {
                inWord = false;
                k = k + 1;
            }
        }
    }
    if (inWord)
        names.push(text.slice(start, text.length));
    return names;
}
/** Where the white space at the start of `line` from its character `k` on ends. */
function spacesEnd(line, k) {
    //@ type k nat
    //@ decreases line.length - k
    if (k < line.length && isSpace(line.slice(k, k + 1)))
        return spacesEnd(line, k + 1);
    return k;
}
/** Where the white space at the start of `line` ends, as {@link spacesEnd} says. */
function leadingSpaces(line) {
    //@ type k nat
    //@ ensures \result === spacesEnd(line, 0)
    //@ ensures \result >= 0
    let k = 0;
    let more = k < line.length && isSpace(line.slice(k, k + 1));
    while (more) {
        //@ invariant spacesEnd(line, k) === spacesEnd(line, 0)
        //@ invariant more <==> k < line.length && isSpace(line.slice(k, k + 1))
        //@ decreases line.length - k
        k = k + 1;
        more = k < line.length && isSpace(line.slice(k, k + 1));
    }
    return k;
}
/** Whether a blanked line starts with white space and then `#lang-`. */
function isIndentedLang(line) {
    // The F* escape scan marks a blanked line that starts with white space and then #lang-, a candidate for a directive a grammar reads as opaque.
    //@ ensures \result <==> (spacesEnd(line, 0) > 0 && line.slice(spacesEnd(line, 0), spacesEnd(line, 0) + 6) === "#lang-")
    const k = leadingSpaces(line);
    return k > 0 && line.slice(k, k + 6) === "#lang-";
}
/** Whether a blanked line starts, after any white space, with three backticks. */
function isFenceLine(line) {
    // The F* escape scan marks a blanked line that starts, after any white space, with three backticks, a candidate for a fenced block.
    //@ ensures \result <==> line.slice(spacesEnd(line, 0), spacesEnd(line, 0) + 3) === "```"
    const k = leadingSpaces(line);
    return k >= 0 && line.slice(k, k + 3) === "```";
}
/** Whether `line` holds a hidden character. */
function hasHiddenChar(line) {
    //@ type k nat
    // The F* escape scan marks each line that holds a bidirectional control or a white space character outside ASCII.
    //@ ensures \result <==> exists(k: nat, k < line.length && isHiddenChar(line.slice(k, k + 1)))
    let found = false;
    let k = 0;
    while (k < line.length) {
        //@ invariant k <= line.length
        //@ invariant found <==> exists(j: nat, j < k && isHiddenChar(line.slice(j, j + 1)))
        //@ decreases line.length - k
        if (isHiddenChar(line.slice(k, k + 1)))
            found = true;
        k = k + 1;
    }
    return found;
}
/**
 * The line, counted from 1, that the source position `at` is on, where `feeds` holds where each of the source's line
 * feeds is, in order: one more than the number of line feeds before `at`. It gallops: from the first feed not known to
 * be before `at`, it tries a jump that doubles while the feed it lands on is before `at` too, and steps one feed at a
 * time after a jump that lands too far, so it reads about the square of the logarithm of the feeds it passes.
 */
function lineOf(feeds, at) {
    //@ requires forall(a: nat, forall(b: nat, a < b && b < feeds.length ==> feeds[a] <= feeds[b]))
    // The F* escape scan puts a mark on the line one more than the number of the source's line feeds before where the mark starts.
    //@ ensures 1 <= \result && \result <= feeds.length + 1
    //@ ensures forall(j: nat, j + 1 < \result ==> feeds[j] < at)
    //@ ensures forall(j: nat, j + 1 >= \result && j < feeds.length ==> feeds[j] >= at)
    let lo = 0;
    let step = 1;
    while (0 <= lo && lo < feeds.length && feeds[lo] < at) {
        //@ invariant 0 <= lo && lo <= feeds.length && 1 <= step
        //@ invariant forall(j: nat, j < lo ==> feeds[j] < at)
        //@ decreases (feeds.length - lo).toNat
        const next = lo + step;
        if (0 <= next && next < feeds.length && feeds[next] < at) {
            lo = next + 1;
            step = step * 2;
        }
        else {
            lo = lo + 1;
            step = 1;
        }
    }
    return lo + 1;
}
/**
 * Whether a name is a record's field, which names no escape hatch: right after `dot`, the token before it, with no
 * space between (`touchesName`), and that token right after another (`touchesBefore`) that isn't a capitalized name
 * (`beforeCapitalized`). `x.admit` and `(f x).admit` are fields; `Prims.admit` and `Prims .admit` aren't.
 */
function isFieldName(dot, touchesName, touchesBefore, beforeCapitalized) {
    // The F* escape scan leaves out a name right after a dot that comes right after a token other than a capitalized name, a record's field.
    //@ ensures \result <==> (dot === "." && touchesName && touchesBefore && !beforeCapitalized)
    return dot === "." && touchesName && touchesBefore && !beforeCapitalized;
}
// The spot functions: exact answers, each proved and each run by fstar-scan-rules.test.ts.
// pdd_spot: admit is an escape name.
//@ ensures \result === true
function spotAdmitIsEscape() {
    return isEscapeName("admit");
}
// pdd_spot: a name that only starts like an escape name, or differs in case, isn't one.
//@ ensures \result === false
function spotNearNameIsNoEscape() {
    return isEscapeName("admits") || isEscapeName("Admit") || isEscapeName("_admit");
}
// pdd_spot: z3smtopt sets solver options from inside a module, and set_option doesn't.
//@ ensures \result === [true, false]
function spotSolverOverride() {
    return [isSolverOverride("z3smtopt"), isSolverOverride("set_option")];
}
// pdd_spot: z3rlimit only tunes the solver, and admit_smt_queries admits.
//@ ensures \result === [true, false]
function spotHarmlessOption() {
    return [isHarmlessOption("z3rlimit"), isHarmlessOption("admit_smt_queries")];
}
// pdd_spot: each -- that a word character follows names an option, and a dash or space ends it.
//@ ensures \result === ["x", "a", "b"]
function spotOptionNames() {
    return optionNames("---x --a--b -- --");
}
// pdd_spot: an option at the end of the text is read to its end.
//@ ensures \result === ["lax"]
function spotOptionAtEnd() {
    return optionNames(" --lax");
}
// pdd_spot: a single dash names no option.
//@ ensures \result.length === 0
function spotSingleDash() {
    return optionNames("-x - -y");
}
// pdd_spot: #lang- after white space is marked, and at the start of the line it isn't.
//@ ensures \result === [true, false]
function spotIndentedLang() {
    return [isIndentedLang(" \t#lang-pulse"), isIndentedLang("#lang-pulse")];
}
// pdd_spot: three backticks at a line's start or after white space start a fence, and after other text they don't.
//@ ensures \result === [true, true, false]
function spotFenceLine() {
    return [isFenceLine("```pulse"), isFenceLine("  ```"), isFenceLine("x ```")];
}
// pdd_spot: a right-to-left override is a hidden character, and a tab isn't.
//@ ensures \result === true
function spotHiddenChar() {
    return hasHiddenChar("a\u202eb") && !hasHiddenChar("a\tb");
}
// pdd_spot: a no-break space is white space outside ASCII, so it is a hidden character.
//@ ensures \result === true
function spotNoBreakSpaceHidden() {
    return hasHiddenChar("a\u00a0b");
}
// pdd_spot: a vertical tab is white space inside ASCII, so it isn't a hidden character.
//@ ensures \result === false
function spotVerticalTabNotHidden() {
    return hasHiddenChar("a\u000bb");
}
// pdd_spot: a position on a line feed is on the line that feed ends, one after it on the next line, and one after the last on the last line.
//@ ensures \result === [1, 2, 3]
function spotLineOf() {
    return [lineOf([3, 7], 3), lineOf([3, 7], 4), lineOf([3, 7], 9)];
}
// pdd_spot: with no line feeds, every position is on line 1.
//@ ensures \result === 1
function spotLineOfNoFeeds() {
    return lineOf([], 5);
}
// pdd_spot: a name after a dot after a lowercase name or a bracket is a field, and after a capitalized name or a space it isn't.
//@ ensures \result === [true, false, false, false, false]
function spotFieldName() {
    return [isFieldName(".", true, true, false), isFieldName(".", true, true, true), isFieldName(".", true, false, false), isFieldName(".(", true, true, false), isFieldName(".", false, true, false)];
}
return { isEscapeName, isSolverOverride, isHarmlessOption, isWordChar, isSpace, isHiddenChar, optionsFrom, optionNames, spacesEnd, leadingSpaces, isIndentedLang, isFenceLine, hasHiddenChar, lineOf, isFieldName, spotAdmitIsEscape, spotNearNameIsNoEscape, spotSolverOverride, spotHarmlessOption, spotOptionNames, spotOptionAtEnd, spotSingleDash, spotIndentedLang, spotFenceLine, spotHiddenChar, spotNoBreakSpaceHidden, spotVerticalTabNotHidden, spotLineOf, spotLineOfNoFeeds, spotFieldName };
})();

// backends/fstar-kit/fstar-unicode.ts
const module_backends_fstar_kit_fstar_unicode = (() => {
/*
 * Copied from F* (https://github.com/FStarLang/FStar), src/parser/FStarC.Parser.Unicode.fst at the commits
 * `auditedFStarCommits` in fstar-lexer.ts names: its seven range tables, unchanged.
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

// backends/fstar-kit/fstar-lexer.ts
const module_backends_fstar_kit_fstar_lexer = (() => {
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
 * The F* source scan's lexer: which text of an F* or Pulse file F* reads as code, as F*'s tokens, the text with what
 * F* doesn't read as code blanked, and the option pragmas. fstar-lexer-rules.ts, which LemmaScript proves, decides all of
 * it from the text's units and the Unicode tables this file reads (`fstarMarks`); this file reads the tables, turns the
 * marks back into the blanked text, the tokens and the pragmas, and reads a pragma's string as F* does. report.ts's scan marks what fstar-scan-rules.ts's rules pick
 * out of them. The lexer is a port of F*'s own lexer at the pinned commits (FStarC.Parser.Lexer, which Pulse's grammar
 * lexes fenced blocks and `#lang-` sections with too): at each token it takes the longest match among F*'s rules, a tie
 * going to the earlier rule, so every token ends where F*'s ends. A comment or a string starts only where F* starts one: never inside a longer token (`.(*` is `.(` and `*`,
 * `\//` is `\/` and `/`, `'a''"'` is the name `'a''` and a string), and always after one (`#check'"'` is a pragma and
 * a character literal). The scan blanks every comment and string body and keeps every line feed, so each mark lands on
 * the line F* reports.
 */
const { fstarMarks } = module_backends_fstar_kit_fstar_lexer_rules;
const { isFieldName } = module_backends_fstar_kit_fstar_scan_rules;
const { lowercaseLetters, mathSymbols, modifierLetters, otherLetters, spaceSeparators, titlecaseLetters, uppercaseLetters } = module_backends_fstar_kit_fstar_unicode;
/**
 * The F* commits whose lexer (src/parser/FStarC.Parser.Lexer.fst), Unicode tables (src/parser/FStarC.Parser.Unicode.fst)
 * and code point reading (src/basic/FStarC.String-ocaml.fst) this scan follows: the release pulse-c pins and the source
 * build pal-csharp pins. The three files are the same at both. fstar-lexer.test.ts fails when either pin moves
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
function star(text, i, f) {
    let j = i;
    while (f(codePointAt(text, j)))
        j = nextAt(text, j);
    return j;
}
function matchNewline(text, i) {
    const c = codePointAt(text, i);
    if (c === 13 && text.charCodeAt(i + 1) === 10)
        return i + 2;
    return isNewlineChar(c) ? nextAt(text, i) : -1;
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
/** The rule each token mark stands for (see `fstarMarks`). */
const markRules = {
    a: "any", b: "backtick", c: "code", e: "early", g: "greater", i: "ident", k: "block", l: "lang", n: "name", o: "operator", p: "early", s: "string", v: "string", w: "keywordOperator",
};
/**
 * `text` as fstar-lexer-rules.ts reads it: `units`, each UTF-16 unit that is ASCII as itself and each other as U+007F,
 * and the tables, each set at a code point's first unit from F*'s Unicode tables (see `Tables`).
 */
function unitsOf(text) {
    const units = [];
    const columns = [[], [], [], [], [], [], [], []];
    for (let i = 0; i < text.length;) {
        const c = codePointAt(text, i);
        const width = c > 0xffff ? 2 : 1;
        const flags = [
            isIdentStart(c),
            isIdentChar(c),
            isConstructorStart(c),
            isAnyWhite(c),
            false,
            c >= 128 && inCategory(c, mathSymbol),
            c === 0x2203 || c === 0x2200,
            width === 2,
        ];
        for (let unit = 0; unit < width; unit++) {
            const code = text.charCodeAt(i + unit);
            units.push(code < 128 ? text.charAt(i + unit) : "\u007f");
            flags.forEach((flag, k) => columns[k].push(k === 4 ? (unit === 0 && c === 13 ? "2" : unit === 0 && isNewlineChar(c) ? "1" : "0") : unit === 0 && flag ? "1" : "0"));
        }
        i += width;
    }
    const [identStart, identChar, ctorStart, white, lineBreak, math, quant, wide] = columns.map(column => column.join(""));
    return { units: units.join(""), tables: { identStart: identStart, identChar: identChar, ctorStart: ctorStart, white: white, lineBreak: lineBreak, math: math, quant: quant, wide: wide } };
}
/** `text` lexed as F* lexes it from its start: the text with comments and string bodies blanked, the tokens F* reads as code, and its option pragmas. */
function lex(text) {
    const { units, tables } = unitsOf(text);
    const marks = fstarMarks(units, tables);
    let blanked = "";
    for (let k = 0; k < text.length; k++)
        blanked += (marks[k] === "#" || marks[k] === "*") && text[k] !== "\n" ? " " : text[k];
    const tokens = [];
    const letters = [];
    for (let k = 0; k < marks.length;) {
        const letter = marks[k];
        if (!(letter in markRules)) {
            k++;
            continue;
        }
        const inString = letter === "s" || letter === "v";
        let end = k + 1;
        while (end < marks.length && (marks[end] === "-" || (inString && marks[end] === "*")))
            end++;
        tokens.push({ start: k, end, rule: markRules[letter] });
        letters.push(letter);
        k = end;
    }
    const pragmas = [];
    tokens.forEach((token, index) => {
        if (letters[index] !== "p")
            return;
        const next = tokens[index + 1];
        let options;
        if (next !== undefined && letters[index + 1] === "v") {
            let body = next.start + 1;
            while (body < marks.length && marks[body] === "*")
                body++;
            options = stringLiteral(text.slice(0, body), next.start + 1).value;
        }
        pragmas.push({ at: token.start, options });
    });
    return { blanked, tokens, pragmas };
}
/**
/**
 * `source` with what F* doesn't read as code blanked: each character of a comment and of a string's body becomes a
 * space, except a line feed, which stays. Everything else, the quotes around strings included, is kept as it is, so
 * the result has the source's length and its line feeds in the same places.
 */
function blankFStar(source) {
    return lex(source).blanked;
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
        const field = dot !== undefined && before !== undefined && isFieldName(source.slice(dot.start, dot.end), dot.end === token.start, before.end === dot.start, before.rule === "name");
        return field ? undefined : [text];
    });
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
return { auditedFStarCommits, lex, blankFStar, namesOf, lineStarts };
})();

// backends/fstar-kit/report.ts
const module_backends_fstar_kit_report = (() => {
const { readFStarOutput } = module_readers_fstar;
const { describeReport } = module_readers_fstar_rules;
const { printedPath, printedText } = module_workflows_lib_printed_path;
const { lex, lineStarts, namesOf } = module_backends_fstar_kit_fstar_lexer;
const { hasHiddenChar, isEscapeName, isFenceLine, isHarmlessOption, isIndentedLang, isSolverOverride, lineOf, optionNames } = module_backends_fstar_kit_fstar_scan_rules;
/** F*'s escape-hatch report: every use of `assume`, `admit`, `magic`, `unsafe_coerce`, a top-level `assume` and the options that admit queries, under `--report_assumes`. */
const escapeReport = 335;
/** "Tactics admitted goal": a goal a tactic such as `tadmit` admitted, which `--report_assumes` reports only as this warning. */
const tacticAdmit = 296;
/**
 * Each issue F* printed in `output`, read by readers/fstar.ts, its number -1 when F* gives none; the most errors F* says it
 * reported, 0 when it says none; each module F* says it verified as an implementation (`Verified module: <name>`);
 * whether F* says it discharged every verification condition; and each line that isn't an issue or one of F*'s own
 * lines of what it verified or reported, which a reader can't use.
 */
function readFStarMessages(output) {
    const read = readFStarOutput(output);
    const messages = read.records.flatMap(record => record.kind === "issue" ? [{ ...record.issue, number: record.issue.number ?? -1 }] : []);
    const errorsReported = Math.max(0, ...read.records.flatMap(record => record.kind === "errors" ? [record.count] : []));
    const verified = read.records.flatMap(record => record.kind === "verified" && !record.iface ? [record.module] : []);
    const discharged = read.records.some(record => record.kind === "errors" && record.count === 0);
    return { messages, errorsReported, verified, discharged, unreadable: read.unread };
}
/**
 * What F* said, as lines to read: each module it verified, each error, each escape hatch it reported (335, from
 * `--report_assumes`) and each goal a tactic admitted (296), by file and line. F* reports nothing for `assume val`,
 * `[@@admitted]` or Pulse's own `admit()`, `assume_` and `assume p`, so an empty list of escapes says only that F* saw none.
 */
function describeFStarOutput(output) {
    const read = readFStarOutput(output);
    // F*'s module names, files and texts are its own output, which the report quotes, so each control in them is written as \u{…}.
    const verified = read.records.flatMap(record => record.kind === "verified" ? [{ name: printedText(record.module), iface: record.iface }] : []);
    const issues = read.records.flatMap(record => record.kind === "issue" ? [issueFacts(record.issue)] : []);
    return describeReport(verified, issues, read.unread.length);
}
/** `issue` as the report's rules take it: a number and a file each with whether F* gave one. */
const issueFacts = (issue) => ({
    level: issue.level, numbered: issue.number !== undefined, number: issue.number ?? 0, fileKnown: issue.file !== undefined, file: issue.file === undefined ? "" : printedPath(issue.file), line: issue.line, text: printedText(issue.text),
});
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
                add(lineOf(feeds, token.start), name, token.start);
            else if (isSolverOverride(name))
                add(lineOf(feeds, token.start), name + ": solver options set from inside the module", token.start);
        }
    });
    for (const pragma of pragmas) {
        for (const option of optionNames(pragma.options ?? ""))
            if (!isHarmlessOption(option))
                add(lineOf(feeds, pragma.at), "option --" + option, pragma.at);
    }
    const starts = lineStarts(blanked);
    starts.forEach((start, index) => {
        const text = blanked.slice(start, starts[index + 1] ?? blanked.length);
        if (isIndentedLang(text))
            add(lineOf(feeds, start), "#lang line with leading spaces: F* checks what follows, but a grammar reads it as opaque");
        if (isFenceLine(text))
            add(lineOf(feeds, start), "fenced block F* checks as Pulse");
    });
    for (const [index, text] of source.split("\n").entries()) {
        if (hasHiddenChar(text))
            add(index + 1, "hidden or non-ASCII whitespace character");
        if (text.includes("\ufffd"))
            add(index + 1, "U+FFFD, what a byte that isn't UTF-8 reads as: F* reads such bytes differently, so the scan can't follow it past them");
    }
    return [...byLine.keys()].sort((a, b) => a - b).flatMap(line => byLine.get(line));
}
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
return { escapeReport, tacticAdmit, readFStarMessages, describeFStarOutput, escapeNames, solverOverrides, scanMarks, scanFStarSource, fstarEnvironmentNotes };
})();

// readers/clang-ast-rules.ts
const module_readers_clang_ast_rules = (() => {
/**
 * The decisions readers/clang-ast.ts makes while it reads clang's JSON AST, on plain values, proved with LemmaScript:
 * which file and line each place clang printed is in, whether the tree's root and each node of it can be read, and
 * whether a function declaration becomes a record, is left out, or is unread. JSON.parse, the walk of the tree, the
 * shape checks of a place and a node, and the words of each unread line stay in clang-ast.ts.
 */
/** Whether any of the first `n` places printed a file. */
//@ pure
function fileBefore(places, n) {
    //@ type n nat
    //@ decreases n
    if (n < 1 || n > places.length)
        return false;
    if (places[n - 1].fileGiven)
        return true;
    return fileBefore(places, n - 1);
}
/** The file the last of the first `n` places that printed one printed, or "" when none did. */
//@ pure
function lastFile(places, n) {
    //@ type n nat
    //@ decreases n
    if (n < 1 || n > places.length)
        return "";
    if (places[n - 1].fileGiven)
        return places[n - 1].file;
    return lastFile(places, n - 1);
}
/** Whether any of the first `n` places printed a line. */
//@ pure
function lineBefore(places, n) {
    //@ type n nat
    //@ decreases n
    if (n < 1 || n > places.length)
        return false;
    if (places[n - 1].lineGiven)
        return true;
    return lineBefore(places, n - 1);
}
/** The line the last of the first `n` places that printed one printed, or 0 when none did. */
//@ pure
function lastLine(places, n) {
    //@ type n nat
    //@ decreases n
    if (n < 1 || n > places.length)
        return 0;
    if (places[n - 1].lineGiven)
        return places[n - 1].line;
    return lastLine(places, n - 1);
}
/**
 * The places clang printed, `places`, in the order it printed them, each read from those before it: clang prints a
 * place's file only when it differs from the place before it, and its line only when the file or the line does.
 */
function readPlaces(places) {
    //@ type i nat
    // Each place clang printed is in the file and on the line printed last at or before it, and one before any file or line is in no file
    //@ ensures \result.length === places.length
    //@ ensures forall(k: nat, k < places.length ==> \result[k].known === (fileBefore(places, k + 1) && lineBefore(places, k + 1)) && \result[k].offset === places[k].offset)
    //@ ensures forall(k: nat, k < places.length ==> \result[k].file === lastFile(places, k + 1) && \result[k].line === lastLine(places, k + 1))
    const read = [];
    let file = "";
    let fileKnown = false;
    let line = 0;
    let lineKnown = false;
    let i = 0;
    while (i < places.length) {
        //@ invariant i <= places.length
        //@ invariant read.length === i
        //@ invariant fileKnown === fileBefore(places, i) && file === lastFile(places, i)
        //@ invariant lineKnown === lineBefore(places, i) && line === lastLine(places, i)
        //@ invariant forall(k: nat, k < i ==> read[k].known === (fileBefore(places, k + 1) && lineBefore(places, k + 1)) && read[k].offset === places[k].offset)
        //@ invariant forall(k: nat, k < i ==> read[k].file === lastFile(places, k + 1) && read[k].line === lastLine(places, k + 1))
        //@ decreases places.length - i
        const place = places[i];
        if (place.fileGiven) {
            file = place.file;
            fileKnown = true;
        }
        if (place.lineGiven) {
            line = place.line;
            lineKnown = true;
        }
        read.push({ known: fileKnown && lineKnown, file: file, line: line, offset: place.offset });
        i = i + 1;
    }
    return read;
}
/**
 * Whether the tree can be read at all: "not-a-translation-unit" when its root isn't a translation unit's
 * (`translationUnit`), "no-declarations" when the translation unit doesn't list its declarations (`listed`), which clang
 * prints even when there are none, so a tree without the list is cut short, and "read" otherwise.
 */
function rootVerdict(translationUnit, listed) {
    // A tree is read only when its root is a translation unit that lists its declarations
    //@ ensures \result === "read" <==> (translationUnit && listed)
    //@ ensures \result === (!translationUnit ? "not-a-translation-unit" : !listed ? "no-declarations" : "read")
    if (!translationUnit)
        return "not-a-translation-unit";
    if (!listed)
        return "no-declarations";
    return "read";
}
/**
 * What becomes of a node of the tree: "not-a-node" when it isn't an object (`object`), "children-not-listed" when it
 * has children (`childrenGiven`) that aren't a list (`childrenListed`), both unread, and "read" otherwise.
 */
function nodeVerdict(object, childrenGiven, childrenListed) {
    // A node of the tree is read only when it is an object whose children, when it has any, are a list, and is unread otherwise
    //@ ensures \result === "read" <==> (object && (!childrenGiven || childrenListed))
    //@ ensures \result === (!object ? "not-a-node" : childrenGiven && !childrenListed ? "children-not-listed" : "read")
    if (!object)
        return "not-a-node";
    if (childrenGiven && !childrenListed)
        return "children-not-listed";
    return "read";
}
/**
 * What becomes of a function declaration: "left-out" for one clang made up itself (`implicit`), a builtin it declares;
 * "record" for one with an id (`idText`), a name (`nameText`), an earlier declaration (`earlierGiven`) named as clang
 * names one (`earlierText`) when it has one, and a start in a file (`started`); and otherwise the first reason it is
 * unread: "no-id-or-name", "bad-earlier" or "no-start".
 */
function functionVerdict(implicit, idText, nameText, earlierGiven, earlierText, started) {
    // A function clang made up is left out, and any other is a record exactly when it has an id, a name, an earlier declaration as clang names one, and a start, and is unread otherwise
    //@ ensures \result === "left-out" <==> implicit
    //@ ensures \result === "record" <==> (!implicit && idText && nameText && (!earlierGiven || earlierText) && started)
    // Note: the exact verdict, with the first unread reason that holds.
    //@ ensures \result === (implicit ? "left-out" : !(idText && nameText) ? "no-id-or-name" : earlierGiven && !earlierText ? "bad-earlier" : !started ? "no-start" : "record")
    if (implicit)
        return "left-out";
    if (!idText || !nameText)
        return "no-id-or-name";
    if (earlierGiven && !earlierText)
        return "bad-earlier";
    if (!started)
        return "no-start";
    return "record";
}
// The spot functions sit here, beside the helpers the contracts name: lsc writes an imported function's contract into the
// tests module without those helpers, so a spot there couldn't build. clang-ast-rules.test.ts runs them in Node, and its
// refuted spots claim a wrong answer from a spot's proved contract.
/** Four places as clang prints them: a file and a line, then neither, then a line alone, then a file alone. */
//@ pure
function samplePlaces() {
    // Note: the call is the function itself, which the spot functions rely on.
    //@ ensures \result === samplePlaces()
    return [
        { fileGiven: true, file: "a.c", lineGiven: true, line: 3, offset: 10 },
        { fileGiven: false, file: "", lineGiven: false, line: 0, offset: 20 },
        { fileGiven: false, file: "", lineGiven: true, line: 5, offset: 30 },
        { fileGiven: true, file: "b.h", lineGiven: false, line: 0, offset: 40 },
    ];
}
// pdd_spot: the first place is on the line it printed.
//@ ensures \result === 3
function spotFirstLine() {
    const read = readPlaces(samplePlaces());
    if (read.length !== 4)
        return 0;
    return read[0].line;
}
// pdd_spot: a place that prints nothing keeps its own offset.
//@ ensures \result === 20
function spotSecondOffset() {
    const read = readPlaces(samplePlaces());
    if (read.length !== 4)
        return 0;
    return read[1].offset;
}
// pdd_spot: a place that prints a line alone keeps its own offset.
//@ ensures \result === 30
function spotThirdOffset() {
    const read = readPlaces(samplePlaces());
    if (read.length !== 4)
        return 0;
    return read[2].offset;
}
// pdd_spot: a place that prints no file is in the file printed before it.
//@ ensures \result === "a.c"
function spotCarriedFile() {
    const read = readPlaces(samplePlaces());
    if (read.length !== 4)
        return "";
    return read[1].file;
}
// pdd_spot: a place that prints a line alone keeps the file and takes the line.
//@ ensures \result === 5
function spotCarriedLine() {
    const read = readPlaces(samplePlaces());
    if (read.length !== 4)
        return 0;
    return read[2].line;
}
// pdd_spot: a place that prints a new file alone keeps the line printed before it.
//@ ensures \result === 5
function spotNewFileKeepsLine() {
    const read = readPlaces(samplePlaces());
    if (read.length !== 4)
        return 0;
    return read[3].line;
}
// pdd_spot: a place keeps its own offset.
//@ ensures \result === 40
function spotOwnOffset() {
    const read = readPlaces(samplePlaces());
    if (read.length !== 4)
        return 0;
    return read[3].offset;
}
// pdd_spot: a place before any file is in no file.
//@ ensures \result === false
function spotNoFileYet() {
    const read = readPlaces([{ fileGiven: false, file: "", lineGiven: true, line: 1, offset: 0 }]);
    if (read.length !== 1)
        return true;
    return read[0].known;
}
// pdd_spot: a translation unit that lists its declarations is read.
//@ ensures \result === "read"
function spotRootRead() {
    return rootVerdict(true, true);
}
// pdd_spot: a root that isn't a translation unit is unread.
//@ ensures \result === "not-a-translation-unit"
function spotRootNotTranslationUnit() {
    return rootVerdict(false, true);
}
// pdd_spot: a translation unit with no list of declarations is cut short.
//@ ensures \result === "no-declarations"
function spotRootCutShort() {
    return rootVerdict(true, false);
}
// pdd_spot: an object node with no children is read.
//@ ensures \result === "read"
function spotNodeRead() {
    return nodeVerdict(true, false, false);
}
// pdd_spot: a node that isn't an object is unread.
//@ ensures \result === "not-a-node"
function spotNodeNotObject() {
    return nodeVerdict(false, false, false);
}
// pdd_spot: a node whose children aren't a list is unread.
//@ ensures \result === "children-not-listed"
function spotNodeChildrenNotListed() {
    return nodeVerdict(true, true, false);
}
// pdd_spot: a function with an id, a name, an earlier declaration and a start is a record.
//@ ensures \result === "record"
function spotFunctionRecord() {
    return functionVerdict(false, true, true, true, true, true);
}
// pdd_spot: a first declaration with no earlier one is a record.
//@ ensures \result === "record"
function spotFirstDeclaration() {
    return functionVerdict(false, true, true, false, false, true);
}
// pdd_spot: a builtin clang declares itself is left out, whatever else it lacks.
//@ ensures \result === "left-out"
function spotImplicitLeftOut() {
    return functionVerdict(true, false, false, true, false, false);
}
// pdd_spot: a function with no name is unread.
//@ ensures \result === "no-id-or-name"
function spotNoName() {
    return functionVerdict(false, true, false, false, false, true);
}
// pdd_spot: an earlier declaration named in no way clang does is unread.
//@ ensures \result === "bad-earlier"
function spotBadEarlier() {
    return functionVerdict(false, true, true, true, false, true);
}
// pdd_spot: a function with an earlier declaration but no start in a file is unread for its start.
//@ ensures \result === "no-start"
function spotEarlierNoStart() {
    return functionVerdict(false, true, true, true, true, false);
}
// pdd_spot: a function that starts at no place in a file is unread.
//@ ensures \result === "no-start"
function spotNoStart() {
    return functionVerdict(false, true, true, false, false, false);
}
return { fileBefore, lastFile, lineBefore, lastLine, readPlaces, rootVerdict, nodeVerdict, functionVerdict, samplePlaces, spotFirstLine, spotSecondOffset, spotThirdOffset, spotCarriedFile, spotCarriedLine, spotNewFileKeepsLine, spotOwnOffset, spotNoFileYet, spotRootRead, spotRootNotTranslationUnit, spotRootCutShort, spotNodeRead, spotNodeNotObject, spotNodeChildrenNotListed, spotFunctionRecord, spotFirstDeclaration, spotImplicitLeftOut, spotNoName, spotBadEarlier, spotEarlierNoStart, spotNoStart };
})();

// readers/clang-ast.ts
const module_readers_clang_ast = (() => {
const { functionVerdict, nodeVerdict, readPlaces, rootVerdict } = module_readers_clang_ast_rules;
const { printedText } = module_workflows_lib_printed_path;
const isObject = (value) => typeof value === "object" && value !== null && !Array.isArray(value);
/** Whether `value` is a place as clang prints one: a byte offset, a column and a token's length. */
const isPlace = (value) => typeof value.offset === "number" && typeof value.col === "number" && typeof value.tokLen === "number";
/** The place a source location stands for: the expanded one of a place a macro made, or the spelled one. */
function located(places, location, which) {
    if (!isObject(location))
        return undefined;
    const place = isObject(location[which]) ? location[which] : location;
    return places.get(place);
}
/**
 * The function declarations of clang's JSON AST, `json`: each `FunctionDecl` at any depth, but the ones clang made up
 * itself (a builtin it declares). One clang wrote without an id, a name, a start in a file, or an earlier declaration
 * that names one, is unread.
 */
function readClangAst(json) {
    let root;
    try {
        root = JSON.parse(json);
    }
    catch (error) {
        return { records: [], unread: [`it isn't JSON: ${printedText(error instanceof Error ? error.message : String(error))}`] };
    }
    const rooted = rootVerdict(isObject(root) && root.kind === "TranslationUnitDecl", isObject(root) && Array.isArray(root.inner));
    if (rooted === "not-a-translation-unit")
        return { records: [], unread: ["it isn't a translation unit's AST"] };
    // clang prints the list of a translation unit's declarations even when it holds none: a tree without it is cut short.
    if (rooted === "no-declarations")
        return { records: [], unread: ["its translation unit holds no list of declarations"] };
    // Every place, in the order clang printed it, to be read from the file and line of the places before it. A declaration
    // is a node of a tree, in an `inner` list; one an expression refers to (`referencedDecl`) is only its name.
    const placeObjects = [];
    const printed = [];
    const functions = [];
    const unread = [];
    const stack = [{ value: root, node: true }];
    while (stack.length) {
        const { value, node } = stack.pop();
        if (Array.isArray(value)) {
            for (let index = value.length - 1; index >= 0; index--)
                stack.push({ value: value[index], node });
            continue;
        }
        const verdict = node ? nodeVerdict(isObject(value), isObject(value) && value.inner !== undefined, isObject(value) && Array.isArray(value.inner)) : "read";
        if (verdict === "not-a-node") {
            unread.push(`a node of its tree is ${printedText(String(JSON.stringify(value)?.slice(0, 80)))}, not a declaration, statement or attribute`);
            continue;
        }
        if (!isObject(value))
            continue;
        if (isPlace(value)) {
            placeObjects.push(value);
            printed.push({
                fileGiven: typeof value.file === "string", file: typeof value.file === "string" ? value.file : "",
                lineGiven: typeof value.line === "number", line: typeof value.line === "number" ? value.line : 0, offset: value.offset,
            });
        }
        if (node && value.kind === "FunctionDecl")
            functions.push(value);
        if (verdict === "children-not-listed")
            unread.push(`a ${printedText(String(value.kind))} node's children aren't a list`);
        const children = Object.entries(value);
        for (let index = children.length - 1; index >= 0; index--)
            stack.push({ value: children[index][1], node: children[index][0] === "inner" && Array.isArray(children[index][1]) });
    }
    const read = readPlaces(printed);
    const places = new Map(placeObjects.map((object, k) => {
        const place = read[k];
        return [object, place.known ? { file: place.file, line: place.line, offset: place.offset } : undefined];
    }));
    const records = [];
    for (const node of functions) {
        const id = typeof node.id === "string" ? node.id : undefined;
        const name = typeof node.name === "string" ? node.name : undefined;
        const earlier = typeof node.previousDecl === "string" ? node.previousDecl : undefined;
        const shown = name ?? "a function";
        const start = isObject(node.range) ? located(places, node.range.begin, "expansionLoc") : undefined;
        const verdict = functionVerdict(node.isImplicit === true, id !== undefined, name !== undefined, node.previousDecl !== undefined, earlier !== undefined, start !== undefined);
        if (verdict === "left-out")
            continue;
        if (verdict === "no-id-or-name") {
            unread.push(`${printedText(shown)} has no id or name`);
            continue;
        }
        if (verdict === "bad-earlier") {
            unread.push(`${printedText(name)} names its earlier declaration in no way clang does`);
            continue;
        }
        if (verdict === "no-start") {
            unread.push(`${printedText(name)} (${printedText(id)}) starts at no place in a file`);
            continue;
        }
        // functionVerdict gives "record" only to a declaration with an id, a name and a start: its proved contract.
        const inner = Array.isArray(node.inner) ? node.inner.filter(isObject) : [];
        const body = inner.find(child => child.kind === "CompoundStmt");
        records.push({
            id: id, name: name, previous: earlier, start: start,
            type: isObject(node.type) && typeof node.type.qualType === "string" ? node.type.qualType : "",
            static: node.storageClass === "static",
            body: body === undefined ? undefined : { empty: !Array.isArray(body.inner) || body.inner.length === 0 },
            annotations: inner.filter(child => child.kind === "AnnotateAttr").map(attribute => ({
                spelled: isObject(attribute.range) ? located(places, attribute.range.begin, "spellingLoc") : undefined,
                args: Array.isArray(attribute.inner) ? attribute.inner.length : 0,
                inherited: attribute.inherited === true,
            })),
        });
    }
    return { records, unread };
}
return { readClangAst };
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
    //@ type i nat
    //@ type start nat
    // Any rule text splits in order into names at exactly the blanks no backslash escapes, every other character kept in its name, and an unescaped backslash at its end left over as dangling.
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
    //@ type i nat
    //@ type j nat
    // Any name with no blank, no #, no $ and no backslash at its end, such as a Windows path with none of these, reads back exactly as written, every backslash kept.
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
const { printedText } = module_workflows_lib_printed_path;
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
    unread.push(...lines.filter(line => !separator.test(line)).map(line => `"${printedText(line.trim())}" isn't a rule`));
    unread.push(...rules.filter(line => !line.slice(0, line.search(separator)).trim()).map(line => `"${printedText(line.trim())}" names no target`));
    const [first, ...rest] = rules.map(line => line.slice(line.search(separator) + 1));
    if (first === undefined)
        unread.push("it holds no rule");
    unread.push(...rest.filter(rule => rule.trim()).map(rule => `a second rule names "${printedText(rule.trim())}"`));
    const files = [];
    const named = ruleNames(first ?? "");
    // GCC and clang name the file they compiled first, so a first rule that names nothing isn't one they wrote.
    if (first !== undefined && !named.names.length)
        unread.push("its first rule names no prerequisite");
    if (named.dangling)
        unread.push(`its first rule holds "\\", a backslash that escapes nothing`);
    for (const name of named.names) {
        if (/\$(?!\$)/.test(name.replace(/\$\$/g, "")))
            unread.push(`"${printedText(name)}" holds a $ that isn't Make's $$ escape`);
        else
            files.push(resolve(cwd, unescapeName(name)));
    }
    return { records: files, unread };
}
return { readDepfile };
})();

// readers/git-list-entries.ts
const module_readers_git_list_entries = (() => {
/**
 * The reading of a listing whose every entry ends with one separator, as plain functions of text with no regular
 * expression and no split, so each is proved as written: readers/git-list.ts reads every NUL-separated listing git prints
 * with `-z` (`git ls-files -z`, `git diff --name-only -z`) through them, with the NUL as the separator. Each entry ends
 * with the separator, so it is read exactly as git names it; an empty entry is none git prints, and what follows the
 * last separator is an entry cut short. The proofs hold for any separator, so the SPOTs below use `|` for git's NUL,
 * which keeps the Lean lsc writes from them a text file. Lean counts a text in Unicode scalars and Node in UTF-16 code
 * units; the entries come out the same either way, since a NUL is one code unit and nothing else is looked at.
 */
/**
 * The reading of `text` from its character `i` on, with `entry` read since the last `separator`, `count` entries ended
 * before it, and `records` and `empties` read so far: the separator ends the entry, which is a record unless it is
 * empty, and the text's end leaves the entry read since the last separator over. The reader `readEntries` is held to this.
 */
//@ pure
function entriesFrom(text, separator, i, entry, count, records, empties) {
    //@ type i nat
    //@ decreases text.length - i
    if (i >= text.length)
        return { records, empties, rest: entry };
    const c = text.slice(i, i + 1);
    if (c !== separator)
        return entriesFrom(text, separator, i + 1, entry + c, count, records, empties);
    if (entry === "")
        return entriesFrom(text, separator, i + 1, "", count + 1, records, [...empties, count + 1]);
    return entriesFrom(text, separator, i + 1, "", count + 1, [...records, entry], empties);
}
/** A listing read: each entry the separator ended, in order, the empty ones by number, and what follows the last separator. */
function readEntries(text, separator) {
    // Any listing reads, in order, as each entry the separator ends, every non-empty one a record and every empty one unread, with an entry no separator ends left over.
    //@ type i nat
    //@ ensures \result === entriesFrom(text, separator, 0, "", 0, [], [])
    //@ ensures \result.rest === "" <==> (text === "" || text.slice(text.length - 1, text.length) === separator)
    //@ ensures forall(k: nat, k < \result.records.length ==> \result.records[k] !== "")
    const records = [];
    const empties = [];
    let entry = "";
    let count = 0;
    let i = 0;
    while (i < text.length) {
        //@ invariant i <= text.length
        //@ invariant entriesFrom(text, separator, i, entry, count, records, empties) === entriesFrom(text, separator, 0, "", 0, [], [])
        //@ decreases text.length - i
        const c = text.slice(i, i + 1);
        if (c !== separator)
            entry = entry + c;
        else {
            if (entry === "")
                empties.push(count + 1);
            else
                records.push(entry);
            count = count + 1;
            entry = "";
        }
        i = i + 1;
    }
    return { records, empties, rest: entry };
}
// The spot functions: exact answers, each proved from the contracts above alone, and each run by git-list-entries.test.ts.
// They sit here, beside the reader their contracts name.
// pdd_spot: a listing whose entries each end with the separator reads as those entries, in order, with nothing left over.
//@ ensures \result === { records: ["a.c", "b c.c"], empties: [], rest: "" }
function spotTwoEntries() {
    return readEntries("a.c|b c.c|", "|");
}
// pdd_spot: an entry no separator ends is left over, never a record.
//@ ensures \result === { records: ["a.c"], empties: [], rest: "b" }
function spotCutShort() {
    return readEntries("a.c|b", "|");
}
// pdd_spot: an empty entry is unread by its number, and the records around it keep their order.
//@ ensures \result === { records: ["a", "b"], empties: [2], rest: "" }
function spotEmptyEntry() {
    return readEntries("a||b|", "|");
}
// pdd_spot: a name git prints with a line feed in it is one entry, read as git names it.
//@ ensures \result === { records: ["a\nb.c"], empties: [], rest: "" }
function spotLineFeedName() {
    return readEntries("a\nb.c|", "|");
}
// pdd_spot: an empty listing has no entry and nothing left over.
//@ ensures \result === { records: [], empties: [], rest: "" }
function spotEmptyListing() {
    return readEntries("", "|");
}
return { entriesFrom, readEntries, spotTwoEntries, spotCutShort, spotEmptyEntry, spotLineFeedName, spotEmptyListing };
})();

// readers/git-list.ts
const module_readers_git_list = (() => {
const { printedText } = module_workflows_lib_printed_path;
const { readEntries } = module_readers_git_list_entries;
/**
 * The reader of a NUL-separated listing git prints with `-z` (`git ls-files -z`, `git diff --name-only -z`): each entry
 * ends with a NUL, so a path is read exactly as git names it, whatever characters it holds. A listing that doesn't end
 * with a NUL was cut short, and an empty entry is none git prints, so each is unread rather than read as a path or as
 * nothing. Given the bytes git printed, a listing that isn't UTF-8 is unread too, never read with a name changed. The
 * listing is read by git-list-entries.ts's proved reader; the decoding and the words of each unread part are this file's.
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
    const read = readEntries(text, "\0");
    const unread = [];
    if (read.rest !== "")
        unread.push(`"${printedText(read.rest)}" ends the listing without a NUL, so it may be cut short`);
    for (const at of read.empties)
        unread.push(`entry ${at} is empty, which git never lists`);
    return { records: read.records, unread };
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
    //@ type at nat
    //@ type end nat
    //@ type valueEnd nat
    //@ type sizeEnd nat
    //@ type i nat
    // Any line of text reads as an nm -P symbol exactly when it is spaces, a name, a space, an nm letter, a hex value with an optional hex size or neither, then spaces, with a value unless it is needed.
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
        const sizeFirst = isHexDigit(line.slice(sizeEnd, sizeEnd + 1));
        let sizeHex = sizeEnd < line.length && sizeFirst;
        while (sizeHex) {
            //@ invariant valueEnd + 1 <= sizeEnd && sizeEnd <= line.length
            //@ invariant forall(i: nat, valueEnd + 1 <= i && i < sizeEnd ==> isHexDigit(line.slice(i, i + 1)))
            //@ invariant sizeHex <==> (sizeEnd < line.length && isHexDigit(line.slice(sizeEnd, sizeEnd + 1)))
            //@ decreases line.length - sizeEnd
            sizeEnd = sizeEnd + 1;
            const sizeNext = isHexDigit(line.slice(sizeEnd, sizeEnd + 1));
            sizeHex = sizeEnd < line.length && sizeNext;
        }
        size = line.slice(valueEnd + 1, sizeEnd);
    }
    // Only spaces may follow what was read.
    let blank = true;
    const rest = value === "" ? end + 2 : size === "" ? valueEnd : sizeEnd;
    let i = rest;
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
const { printedText } = module_workflows_lib_printed_path;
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
            unread.push(printedText(line.trim()));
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
                unread.push(`${printedText(symbol)} ${printedText(type)}, a weak external whose default ${defaults.length ? `is ${printedText(defaults.map(([name, of, at]) => `${name} ${of}${at === undefined ? "" : ` ${at}`}`).join(" and "))}` : "nm doesn't list"}`);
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
            unread.push(printedText(line.trim()));
            continue;
        }
        const [, address, where, described, symbol] = parsed;
        // A symbol the object needs from another one has no address, and every other one has its own.
        if ((address === undefined) !== (where === "undefined")) {
            unread.push(`${printedText(symbol)} in (${printedText(where)}) ${address === undefined ? "with no address" : `at ${address}, where a symbol the object needs has none`}`);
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
            unread.push(`${printedText(symbol)} in (${printedText(where)}) as "${printedText(described.trim())}"`);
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

// shell-line-rules.ts
const module_shell_line_rules = (() => {
/**
 * The decisions shell-lines.ts's `sh` makes, on plain values, proved with LemmaScript: what its POSIX shell reader does
 * with each character of a command, where it refuses a line continuation, where a value may land and when one that
 * starts with `-` is refused, when a word ends a command's options, how long a parameter expansion is, how `sh.path`
 * writes a path, and which words `shellQuote` leaves as they are. shell-lines.ts keeps the reader's frames, the
 * template and the quoting by the proved `shQuote` of shell-words.ts, and asks these rules.
 */
/** Whether `c` is a character a shell reads as itself in a word: an ASCII letter or digit, or one of `_@%+=:,./-`. */
//@ pure
function isPlainChar(c) {
    // Note: the call is the function itself, which the proofs of the loops that call it rely on.
    //@ ensures \result === isPlainChar(c)
    return c !== "" && "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_@%+=:,./-".indexOf(c) >= 0;
}
/**
 * What a POSIX shell reads from the argument `word`, from index `i`, as quote removal does: `'…'` keeps every character
 * inside it, `\c` outside quotes is the character `c` (but a backslash before a newline joins lines instead), and a
 * plain character is itself. `state` is 0 outside quotes, 1 inside single quotes and 2 after a backslash; `acc` is what
 * was read before `i`. It fails (`ok` false) for anything else, which a shell might expand, split or read as syntax, and
 * for a word that ends inside quotes or after a backslash.
 */
//@ pure
function readArgumentFrom(word, i, state, acc) {
    //@ type i nat
    //@ decreases word.length - i
    if (i >= word.length)
        return state === 0 ? { ok: true, text: acc } : { ok: false, text: "" };
    const c = word.slice(i, i + 1);
    if (state === 1) {
        if (c === "'")
            return readArgumentFrom(word, i + 1, 0, acc);
        return readArgumentFrom(word, i + 1, 1, acc + c);
    }
    if (state === 2) {
        if (c === "\n")
            return { ok: false, text: "" };
        return readArgumentFrom(word, i + 1, 0, acc + c);
    }
    if (c === "'")
        return readArgumentFrom(word, i + 1, 1, acc);
    if (c === "\\")
        return readArgumentFrom(word, i + 1, 2, acc);
    if (isPlainChar(c))
        return readArgumentFrom(word, i + 1, 0, acc + c);
    return { ok: false, text: "" };
}
/** What a POSIX shell reads from the whole of the argument `word`. */
//@ pure
function readArgument(word) {
    // Note: a call is the reader itself, which the spot functions below rely on.
    //@ ensures \result === readArgument(word)
    return readArgumentFrom(word, 0, 0, "");
}
/** The inside of `text`'s first `n` characters as `shQuote` writes them: each `'` as `'\''`, as in shell-words.ts. */
//@ pure
function quotedBody(text, n) {
    //@ type n nat
    //@ decreases n
    if (n === 0)
        return "";
    const c = text.slice(n - 1, n);
    return quotedBody(text, n - 1) + (c === "'" ? "'\\''" : c);
}
/** Whether `shellQuote` leaves `word` as it is: it is not empty, and every character of it is plain. */
function isPlainWord(word) {
    //@ type i nat
    // A word goes unquoted only when it is not empty and every character of it is a letter, a digit or one of _@%+=:,./-
    //@ ensures \result <==> (word.length > 0 && forall(k: nat, k < word.length ==> isPlainChar(word.slice(k, k + 1))))
    let plain = word.length > 0;
    let i = 0;
    while (i < word.length) {
        //@ invariant i <= word.length
        //@ invariant plain <==> (word.length > 0 && forall(k: nat, k < i ==> isPlainChar(word.slice(k, k + 1))))
        //@ decreases word.length - i
        if (!isPlainChar(word.slice(i, i + 1)))
            plain = false;
        i = i + 1;
    }
    return plain;
}
/**
 * `shellQuote`'s word for `word`: `word` itself when it is plain, else `quoted`, the proved `shQuote(word)`, which
 * shell-words.ts proves is `'`, `quotedBody(word, word.length)` and `'`.
 */
function shellQuoteWord(word, quoted) {
    //@ requires quoted === "'" + quotedBody(word, word.length) + "'"
    // Every word shellQuote writes is one sh argument that the shell reads back as exactly that word
    //@ ensures readArgument(\result).ok && readArgument(\result).text === word
    // Note: which of the two it writes.
    //@ ensures \result === (word.length > 0 && forall(k: nat, k < word.length ==> isPlainChar(word.slice(k, k + 1))) ? word : quoted)
    if (isPlainWord(word))
        return word;
    return quoted;
}
/**
 * What the shell reader does with the character `c` of a command, `next` the character after it ("" at the end) and
 * `started` whether a word has started:
 * - "single-quote", "double-quote", "escape", "backtick" or "expansion" (`$`) start or continue a word;
 * - "comment" for a `#` that starts a word, "word-end" for a blank, "command-end" for a newline, `;`, `&` or `|`;
 * - "subshell" and "subshell-end" for `(` and `)`;
 * - "here-document" for `<<`, which sh refuses;
 * - "redirection" for `<` or `>`, and "redirection-pair" when `&`, `>` or `|` follows and joins it;
 * - "glob" for `*`, `?`, `[` and `~`, which can expand the word to other names;
 * - "literal" for every other character, which is part of the word as it is.
 */
function commandAction(c, next, started) {
    // The reader gives each character a POSIX shell reads as syntax in a command its action, and reads every other character as part of a word
    //@ ensures \result === (c === "'" ? "single-quote" : c === "\"" ? "double-quote" : c === "\\" ? "escape" : c === "`" ? "backtick" : c === "$" ? "expansion" : c === "#" && !started ? "comment" : c === " " || c === "\t" ? "word-end" : c === "\n" || c === ";" || c === "&" || c === "|" ? "command-end" : c === "(" ? "subshell" : c === ")" ? "subshell-end" : c === "<" && next === "<" ? "here-document" : (c === "<" || c === ">") && (next === "&" || next === ">" || next === "|") ? "redirection-pair" : c === "<" || c === ">" ? "redirection" : c === "*" || c === "?" || c === "[" || c === "~" ? "glob" : "literal")
    if (c === "'")
        return "single-quote";
    if (c === "\"")
        return "double-quote";
    if (c === "\\")
        return "escape";
    if (c === "`")
        return "backtick";
    if (c === "$")
        return "expansion";
    if (c === "#" && !started)
        return "comment";
    if (c === " " || c === "\t")
        return "word-end";
    if (c === "\n" || c === ";" || c === "&" || c === "|")
        return "command-end";
    if (c === "(")
        return "subshell";
    if (c === ")")
        return "subshell-end";
    if (c === "<" && next === "<")
        return "here-document";
    if ((c === "<" || c === ">") && (next === "&" || next === ">" || next === "|"))
        return "redirection-pair";
    if (c === "<" || c === ">")
        return "redirection";
    if (c === "*" || c === "?" || c === "[" || c === "~")
        return "glob";
    return "literal";
}
/**
 * Whether the reader refuses a line continuation at `c`, `next` the character after it ("" at the end), where the frame
 * it reads in is `frame`: "single", "comment" or "escape", or any other.
 */
function continuationRefused(c, next, frame) {
    // A backslash before a newline is refused wherever the shell removes it, everywhere but inside single quotes, in a comment or right after another backslash
    //@ ensures \result <==> (c === "\\" && next === "\n" && frame !== "single" && frame !== "comment" && frame !== "escape")
    return c === "\\" && next === "\n" && frame !== "single" && frame !== "comment" && frame !== "escape";
}
/**
 * Where a value `sh` inserts lands: "word" where the shell reads a word, "not-a-word" anywhere else, and "option" for a
 * value that starts with `-` (`dash`) where it would start a word. `wordFrame` is whether the reader is in a command,
 * `afterLoneDollar` whether a lone `$` comes right before it, `literal` how many literal characters the word holds since
 * its last expansion, `optionsEnded` whether a `--` word ended the command's options, and `redirect` whether the word is
 * a redirection's operand.
 */
function insertionVerdict(wordFrame, afterLoneDollar, dash, literal, optionsEnded, redirect) {
    // A value lands only where the shell reads a word, never right after a lone $, and one that starts with - only after a literal character or a -- that ended the options
    //@ ensures \result === "not-a-word" <==> (!wordFrame || afterLoneDollar)
    //@ ensures \result === "option" <==> (wordFrame && !afterLoneDollar && dash && literal === 0 && !(optionsEnded && !redirect))
    //@ ensures \result === "word" || \result === "not-a-word" || \result === "option"
    if (!wordFrame || afterLoneDollar)
        return "not-a-word";
    if (dash && literal === 0 && !(optionsEnded && !redirect))
        return "option";
    return "word";
}
/**
 * Whether a command's options have ended once its word `word` ends: `quoted` is whether any of the word was quoted,
 * `redirect` whether it is a redirection's operand, and `optionsEnded` whether they had ended before it.
 */
function optionsEndAfter(word, quoted, redirect, optionsEnded) {
    // A word ends a command's options only when it is an unquoted -- that is not a redirection's operand, and options that ended stay ended
    //@ ensures \result <==> (optionsEnded || (!redirect && !quoted && word === "--"))
    if (redirect)
        return optionsEnded;
    return optionsEnded || (word === "--" && !quoted);
}
/** Whether `c` starts a parameter's name: an ASCII letter or `_`. */
//@ pure
function isNameStart(c) {
    // Note: the call is the function itself, which the proofs rely on.
    //@ ensures \result === isNameStart(c)
    return c !== "" && "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz_".indexOf(c) >= 0;
}
/** Whether `c` goes on in a parameter's name: an ASCII letter, a digit or `_`. */
//@ pure
function isNameChar(c) {
    // Note: the call is the function itself, which the proofs of the loops that call it rely on.
    //@ ensures \result === isNameChar(c)
    return c !== "" && "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_".indexOf(c) >= 0;
}
/** Whether `c` is a special parameter or a positional one: a digit, or one of `@*#?$!-`. */
//@ pure
function isSpecialParameter(c) {
    // Note: the call is the function itself, which the proofs rely on.
    //@ ensures \result === isSpecialParameter(c)
    return c !== "" && "0123456789@*#?$!-".indexOf(c) >= 0;
}
/** Where the name that runs from `j` in `text` ends: the first index from `j` on that holds no name character. */
//@ pure
function nameEnd(text, j) {
    //@ type j nat
    //@ decreases text.length - j
    if (j >= text.length)
        return j;
    if (!isNameChar(text.slice(j, j + 1)))
        return j;
    return nameEnd(text, j + 1);
}
/** How many characters the parameter expansion `$name`, `$1` or `$@` at `text[i]` takes; a lone `$` counts as one. */
function parameterLength(text, i) {
    //@ type i nat
    //@ type j nat
    // A parameter expansion takes its $, then a name's letters, digits and underscores, or one special or positional character, and nothing more
    //@ ensures \result === (isNameStart(text.slice(i + 1, i + 2)) ? nameEnd(text, i + 2) - i : isSpecialParameter(text.slice(i + 1, i + 2)) ? 2 : 1)
    const first = text.slice(i + 1, i + 2);
    if (isNameStart(first)) {
        let j = i + 2;
        // The test is isNameChar's, written out: lsc reads a call in a loop's condition as a method's.
        while (j < text.length && "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_".indexOf(text.slice(j, j + 1)) >= 0) {
            //@ invariant i + 2 <= j
            //@ invariant nameEnd(text, j) === nameEnd(text, i + 2)
            //@ decreases text.length - j
            j = j + 1;
        }
        return j - i;
    }
    if (isSpecialParameter(first))
        return 2;
    return 1;
}
/** The operand `sh.path` writes for `path`: `./` before a path that starts with `-`, and the path itself otherwise. */
function pathOperand(path) {
    // A path sh.path writes never starts with -: one that does gets ./ before it, and any other stays as it is
    //@ ensures \result.slice(0, 1) !== "-"
    //@ ensures \result === (path.slice(0, 1) === "-" ? "./" + path : path)
    if (path.slice(0, 1) === "-")
        return "./" + path;
    return path;
}
// The spot functions sit here, beside the helpers the contracts name: lsc writes an imported function's contract into the
// tests module without those helpers, so a spot there couldn't build. shell-line-rules.test.ts runs them in Node, and its
// refuted spots claim a wrong answer from a spot's proved contract.
// pdd_spot: a plain word goes unquoted.
//@ ensures \result === "Z_9@%+=:,./-"
function spotPlainWordStays() {
    return shellQuoteWord("Z_9@%+=:,./-", "'Z_9@%+=:,./-'");
}
// pdd_spot: a word with a space is quoted.
//@ ensures \result === "'a b'"
function spotSpaceQuoted() {
    return shellQuoteWord("a b", "'a b'");
}
// pdd_spot: the empty word is quoted.
//@ ensures \result === "''"
function spotEmptyQuoted() {
    return shellQuoteWord("", "''");
}
// pdd_spot: a word with a quote reads back through the shell.
//@ ensures \result === "it's"
function spotQuoteReadsBack() {
    const word = shellQuoteWord("it's", "'it'\\''s'");
    const read = readArgument(word);
    return read.text;
}
// pdd_spot: a $ is not plain.
//@ ensures \result === false
function spotDollarNotPlain() {
    return isPlainWord("$x");
}
// pdd_spot: a shell reads an unquoted $ as an expansion, not as the word.
//@ ensures \result === false
function spotDollarExpands() {
    return readArgument("$x").ok;
}
// pdd_spot: a ~ is not plain.
//@ ensures \result === false
function spotTildeNotPlain() {
    return isPlainWord("~");
}
// pdd_spot: a quote starts a quoted part of a word.
//@ ensures \result === "single-quote"
function spotSingleQuote() {
    return commandAction("'", "a", false);
}
// pdd_spot: a # where a word starts begins a comment.
//@ ensures \result === "comment"
function spotHashStartsComment() {
    return commandAction("#", "c", false);
}
// pdd_spot: a # inside a word is part of it.
//@ ensures \result === "literal"
function spotHashInWord() {
    return commandAction("#", "c", true);
}
// pdd_spot: a ; ends the command.
//@ ensures \result === "command-end"
function spotSemicolonEndsCommand() {
    return commandAction(";", " ", true);
}
// pdd_spot: << is a here-document.
//@ ensures \result === "here-document"
function spotHereDocument() {
    return commandAction("<", "<", false);
}
// pdd_spot: >& is one redirection operator.
//@ ensures \result === "redirection-pair"
function spotRedirectionPair() {
    return commandAction(">", "&", true);
}
// pdd_spot: > alone is a redirection.
//@ ensures \result === "redirection"
function spotRedirection() {
    return commandAction(">", "", true);
}
// pdd_spot: a ~ can expand the word.
//@ ensures \result === "glob"
function spotTildeGlob() {
    return commandAction("~", "/", false);
}
// pdd_spot: a line continuation inside double quotes is refused.
//@ ensures \result === true
function spotContinuationInDouble() {
    return continuationRefused("\\", "\n", "double");
}
// pdd_spot: inside single quotes a backslash and a newline are text.
//@ ensures \result === false
function spotContinuationInSingle() {
    return continuationRefused("\\", "\n", "single");
}
// pdd_spot: a value lands where a word starts.
//@ ensures \result === "word"
function spotValueInWord() {
    return insertionVerdict(true, false, false, 0, false, false);
}
// pdd_spot: a value inside quotes is not a word.
//@ ensures \result === "not-a-word"
function spotValueInQuotes() {
    return insertionVerdict(false, false, false, 3, true, false);
}
// pdd_spot: a value right after a lone $ is not a word.
//@ ensures \result === "not-a-word"
function spotValueAfterLoneDollar() {
    return insertionVerdict(true, true, false, 0, false, false);
}
// pdd_spot: a value that starts with - where a word starts is refused.
//@ ensures \result === "option"
function spotDashStartsWord() {
    return insertionVerdict(true, false, true, 0, false, false);
}
// pdd_spot: after a --, a - value is a word.
//@ ensures \result === "word"
function spotDashAfterOptionsEnd() {
    return insertionVerdict(true, false, true, 0, true, false);
}
// pdd_spot: a - value as a redirection's operand is still refused.
//@ ensures \result === "option"
function spotDashAsRedirectionOperand() {
    return insertionVerdict(true, false, true, 0, true, true);
}
// pdd_spot: after a literal character, a - value is inside the word.
//@ ensures \result === "word"
function spotDashAfterLiteral() {
    return insertionVerdict(true, false, true, 1, false, false);
}
// pdd_spot: an unquoted -- ends the options.
//@ ensures \result === true
function spotDoubleDashEnds() {
    return optionsEndAfter("--", false, false, false);
}
// pdd_spot: a quoted -- ends nothing.
//@ ensures \result === false
function spotQuotedDoubleDash() {
    return optionsEndAfter("--", true, false, false);
}
// pdd_spot: a -- that is a redirection's operand ends nothing.
//@ ensures \result === false
function spotRedirectionDoubleDash() {
    return optionsEndAfter("--", false, true, false);
}
// pdd_spot: options that ended stay ended.
//@ ensures \result === true
function spotOptionsStayEnded() {
    return optionsEndAfter("x", true, true, true);
}
// pdd_spot: $name takes the $ and its name.
//@ ensures \result === 5
function spotNameParameter() {
    return parameterLength("$name rest", 0);
}
// pdd_spot: $1x takes the $ and one digit.
//@ ensures \result === 2
function spotPositionalParameter() {
    return parameterLength("$1x", 0);
}
// pdd_spot: a $ before a space counts one.
//@ ensures \result === 1
function spotLoneDollar() {
    return parameterLength("$ x", 0);
}
// pdd_spot: ${ counts one: the brace opens an expansion the reader reads on.
//@ ensures \result === 1
function spotBraceParameter() {
    return parameterLength("${x}", 0);
}
// pdd_spot: a path that starts with - gets ./ before it.
//@ ensures \result === "./-rf"
function spotDashPath() {
    return pathOperand("-rf");
}
// pdd_spot: another path stays as it is.
//@ ensures \result === "/a b"
function spotPlainPath() {
    return pathOperand("/a b");
}
return { isPlainChar, readArgumentFrom, readArgument, quotedBody, isPlainWord, shellQuoteWord, commandAction, continuationRefused, insertionVerdict, optionsEndAfter, isNameStart, isNameChar, isSpecialParameter, nameEnd, parameterLength, pathOperand, spotPlainWordStays, spotSpaceQuoted, spotEmptyQuoted, spotQuoteReadsBack, spotDollarNotPlain, spotDollarExpands, spotTildeNotPlain, spotSingleQuote, spotHashStartsComment, spotHashInWord, spotSemicolonEndsCommand, spotHereDocument, spotRedirectionPair, spotRedirection, spotTildeGlob, spotContinuationInDouble, spotContinuationInSingle, spotValueInWord, spotValueInQuotes, spotValueAfterLoneDollar, spotDashStartsWord, spotDashAfterOptionsEnd, spotDashAsRedirectionOperand, spotDashAfterLiteral, spotDoubleDashEnds, spotQuotedDoubleDash, spotRedirectionDoubleDash, spotOptionsStayEnded, spotNameParameter, spotPositionalParameter, spotLoneDollar, spotBraceParameter, spotDashPath, spotPlainPath };
})();

// shell-lines.ts
const module_shell_lines = (() => {
const { commandAction, continuationRefused, insertionVerdict, optionsEndAfter, parameterLength, pathOperand, shellQuoteWord } = module_shell_line_rules;
const { shQuote } = module_shell_words;
/**
 * Shell lines built from a template, where every value is one sh word with its exact characters. `sh` quotes each
 * string it is given with the proved `shQuote`, so no value becomes syntax, a glob, a split or an expansion. Text that
 * `sh`, `sh.raw` or `sh.path` built is inserted as it is, never quoted twice.
 *
 * `sh` reads the template as a POSIX shell does, as far as quoting goes, so a value only ever lands where the shell reads
 * a word: never inside quotes, a comment, backticks, an arithmetic or parameter expansion, or a here-document. What the
 * reader does with each character, where a value may land, the `--` rule and how `sh.path` and `shellQuote` write a
 * word are the proved rules of shell-line-rules.ts; the reader's frames and the template stay here.
 */
const shellTextBrand = Symbol("shell text");
const shellArgumentBrand = Symbol("shell argument");
/** A POSIX shell's reading of quotes, comments and expansions, fed the line's text piece by piece. */
class ShellReader {
    frames = [this.command(false)];
    /** Where the text after the last lone `$` starts: a quote there would make it bash's `$'…'` or `$"…"`. */
    afterLoneDollar = -1;
    command(nested) {
        return { kind: "command", nested, started: false, word: "", quoted: false, literal: 0, redirect: false, optionsEnded: false };
    }
    get current() {
        return this.frames[this.frames.length - 1];
    }
    /** The command frame where the next character would be read as part of a word, or undefined inside quotes and the like. */
    wordFrame() {
        return this.current.kind === "command" ? this.current : undefined;
    }
    /** Whether every quote, expansion, comment and escape the text opened is closed. */
    balanced() {
        return this.frames.length === 1;
    }
    endWord(frame) {
        if (!frame.started)
            return;
        frame.optionsEnded = optionsEndAfter(frame.word, frame.quoted, frame.redirect, frame.optionsEnded);
        Object.assign(frame, { started: false, word: "", quoted: false, literal: 0, redirect: false });
    }
    endCommand(frame) {
        this.endWord(frame);
        frame.redirect = false;
        frame.optionsEnded = false;
    }
    /** Reads the expansion `$…` at `text[i]`, opening `$(`, `$((` or `${`; returns how many characters it read. */
    expansion(text, i) {
        if (text[i + 1] === "(" && text[i + 2] === "(") {
            this.frames.push({ kind: "arithmetic", depth: 2 });
            return 3;
        }
        if (text[i + 1] === "(") {
            this.frames.push(this.command(true));
            return 2;
        }
        if (text[i + 1] === "{") {
            this.frames.push({ kind: "parameter" });
            return 2;
        }
        const length = parameterLength(text, i);
        if (length === 1)
            this.afterLoneDollar = i + 1;
        return length;
    }
    /** Checks that a word inserted at `at`, as `insertion` says, lands where the shell reads a word. */
    check(insertion, at) {
        const frame = this.wordFrame();
        const verdict = insertionVerdict(frame !== undefined, this.afterLoneDollar === at, insertion.dash, frame?.literal ?? 0, frame?.optionsEnded ?? false, frame?.redirect ?? false);
        if (verdict === "not-a-word") {
            throw new Error(`sh puts a value only where the shell reads a word, never inside quotes, a comment, backticks, an arithmetic or parameter expansion, or right after a lone $: ${JSON.stringify(insertion.shown)}`);
        }
        if (verdict === "option") {
            throw new Error(`The value ${JSON.stringify(insertion.shown)} starts with "-", so a program would read it as an option. Put it after a "--" word, pass a path through sh.path, or mark a flag with sh.arg.`);
        }
    }
    /**
     * Reads the whole of `text`, so an operator split across two inserted pieces, such as `<` and `<`, is read as one, and
     * checks each insertion, in offset order, where the reader stands when it reaches it.
     */
    read(text, insertions = []) {
        let next = 0;
        for (let i = 0;;) {
            while (next < insertions.length && insertions[next].at <= i)
                this.check(insertions[next], insertions[next++].at);
            if (i >= text.length)
                return;
            const c = text[i];
            const frame = this.current;
            // The shell removes a backslash before a newline before it reads words, outside single quotes and comments, so
            // `$` or `<` before one joins what follows it: sh doesn't build them.
            if (continuationRefused(c, text[i + 1] ?? "", frame.kind)) {
                throw new Error("sh doesn't build line continuations: the shell removes a backslash before a newline before it reads words, so what follows joins what came before. Write the line whole, or end it and start another.");
            }
            switch (frame.kind) {
                case "escape":
                    this.frames.pop();
                    i++;
                    break;
                case "single":
                    if (c === "'")
                        this.frames.pop();
                    else
                        frame.owner.literal++;
                    i++;
                    break;
                case "double":
                    if (c === "\"")
                        this.frames.pop();
                    else if (c === "$") {
                        frame.owner.literal = 0;
                        i += this.expansion(text, i);
                        break;
                    }
                    else if (c === "`") {
                        frame.owner.literal = 0;
                        this.frames.push({ kind: "backtick" });
                    }
                    else {
                        frame.owner.literal++;
                        if (c === "\\")
                            this.frames.push({ kind: "escape" });
                    }
                    i++;
                    break;
                case "backtick":
                    if (c === "\\")
                        this.frames.push({ kind: "escape" });
                    else if (c === "`")
                        this.frames.pop();
                    i++;
                    break;
                case "comment":
                    if (c === "\n")
                        this.frames.pop();
                    else
                        i++;
                    break;
                case "arithmetic":
                    if (c === "(")
                        frame.depth++;
                    else if (c === ")" && --frame.depth === 0)
                        this.frames.pop();
                    i++;
                    break;
                case "parameter":
                    if (c === "}")
                        this.frames.pop();
                    else if (c === "\\")
                        this.frames.push({ kind: "escape" });
                    else if (c === "'" || c === "\"")
                        this.frames.push({ kind: c === "'" ? "single" : "double", owner: this.command(true) });
                    else if (c === "$") {
                        i += this.expansion(text, i);
                        break;
                    }
                    i++;
                    break;
                case "command":
                    i += this.readCommand(frame, text, i);
                    break;
            }
        }
    }
    /** Reads one character, or one operator or expansion, at `text[i]` in a command frame; returns how many it read. */
    readCommand(frame, text, i) {
        const c = text[i];
        const action = commandAction(c, text[i + 1] ?? "", frame.started);
        switch (action) {
            case "single-quote":
            case "double-quote":
                Object.assign(frame, { started: true, quoted: true });
                this.frames.push({ kind: action === "single-quote" ? "single" : "double", owner: frame });
                break;
            case "escape":
                // A backslash makes the character after it literal.
                Object.assign(frame, { started: true, word: `${frame.word}\\`, literal: frame.literal + 1 });
                this.frames.push({ kind: "escape" });
                break;
            case "backtick":
                Object.assign(frame, { started: true, literal: 0 });
                this.frames.push({ kind: "backtick" });
                break;
            case "expansion":
                Object.assign(frame, { started: true, word: `${frame.word}$`, literal: 0 });
                return this.expansion(text, i);
            case "comment":
                this.frames.push({ kind: "comment" });
                break;
            case "word-end":
                this.endWord(frame);
                break;
            case "command-end":
                this.endCommand(frame);
                break;
            case "subshell":
                this.endCommand(frame);
                this.frames.push(this.command(true));
                break;
            case "subshell-end":
                this.endCommand(frame);
                if (frame.nested)
                    this.frames.pop();
                break;
            case "here-document":
                throw new Error("sh doesn't build here-documents: a value in one would be read as the document's text, not as a word. Pass the text through a file or printf '%s' instead.");
            case "redirection":
            case "redirection-pair":
                // A redirection: the word after it is its operand, never an option or a `--`. `>&`, `<&`, `>>`, `>|` and `<>` are one operator.
                this.endWord(frame);
                frame.redirect = true;
                return action === "redirection-pair" ? 2 : 1;
            case "glob":
                // A glob or a tilde can expand to a name that starts with `-`, as a parameter can.
                Object.assign(frame, { started: true, word: frame.word + c, literal: 0 });
                break;
            default:
                Object.assign(frame, { started: true, word: frame.word + c, literal: frame.literal + 1 });
        }
        return 1;
    }
}
const shellText = (text, insertions = []) => Object.freeze({ [shellTextBrand]: true, text, insertions: Object.freeze([...insertions]), toString: () => text });
const isShellText = (value) => typeof value === "object" && value !== null && shellTextBrand in value;
const isShellArgument = (value) => typeof value === "object" && value !== null && shellArgumentBrand in value;
/** Reads `text` whole, checking each insertion where it lands, and requires it to close everything it opens. */
function checked(text, insertions) {
    const reader = new ShellReader();
    reader.read(text, insertions);
    if (!reader.balanced())
        throw new Error(`Shell text must close every quote, expansion, comment and escape it opens: ${JSON.stringify(text)}`);
    return shellText(text, insertions);
}
/**
 * A shell line from a template. Each interpolated string becomes one quoted sh word, and each array one word per item,
 * separated by spaces. A value that `sh`, `sh.raw` or `sh.path` built goes in as it is. The whole line is then read as a
 * POSIX shell reads it, so every word inserted, here or in text built before, lands where the shell reads a word, and
 * the line must close every quote and expansion it opens. A string that starts with `-` is refused where it would start
 * a word, since a program would read it as an option, unless a `--` word came before it in the same command. A word
 * starts again after an expansion or a glob, which can be empty or split it, and a redirection's operand is never a `--`.
 */
function sh(strings, ...values) {
    let text = strings[0];
    const insertions = [];
    values.forEach((value, index) => {
        const items = Array.isArray(value) ? value : [value];
        items.forEach((item, at) => {
            if (at > 0)
                text += " ";
            if (isShellText(item)) {
                insertions.push({ at: text.length, shown: item.text, dash: false }, ...item.insertions.map(inner => ({ ...inner, at: inner.at + text.length })));
                text += item.text;
            }
            else {
                const word = isShellArgument(item) ? item.value : item;
                insertions.push({ at: text.length, shown: word, dash: !isShellArgument(item) && word.startsWith("-") });
                text += shQuote(word);
            }
        });
        text += strings[index + 1];
    });
    return checked(text, insertions.sort((a, b) => a.at - b.at));
}
/** Shell syntax inserted as it is. It takes a literal only, which the shell-lines class guard checks at each call. */
sh.raw = (literal) => checked(literal, []);
/** A path as an operand, quoted. A relative path that starts with `-` gets `./` before it, so no program reads it as an option. */
sh.path = (path) => shellText(shQuote(pathOperand(path)), [{ at: 0, shown: path, dash: false }]);
/** A value that starts with `-` on purpose, such as a flag a caller passes on. It's still quoted. */
sh.arg = (value) => Object.freeze({ [shellArgumentBrand]: true, value });
/** `word` for a POSIX shell: as it is when every character is plain, otherwise quoted by the proved `shQuote`. */
const shellQuote = (word) => shellQuoteWord(word, shQuote(word));
return { sh, shellQuote };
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
const { shellQuote } = module_shell_lines;
const { printedTail } = module_workflows_lib_printed_path;
/** The file PAL's command line is kept in, beside the modules PAL wrote: one argument a line, PAL's own path first, then every argument before `--outdir`. */
const palArgvFile = "pal.argv";
/** Runs `argv` in `cwd` with `env`, giving back its exit code and output. */
function runCommand(argv, cwd, env = process.env, input) {
    return new Promise(done => {
        const file = commandProgram(argv[0], cwd, env);
        if (file === undefined)
            return done({ code: null, stdout: "", stderr: notOnPath(argv[0]) });
        const child = spawnProgram(file, argv.slice(1), { cwd, env, stdio: [input === undefined ? "ignore" : "pipe", "pipe", "pipe"] });
        // A program that exits before it reads all of `input` closes the pipe: its exit code says how it ended.
        child.stdin?.on("error", () => undefined);
        child.stdin?.end(input);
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
        for (const name of ["compile_commands.json", "compile_flags.txt"]) {
            const path = join(dir, name);
            if (!existsSync(path))
                continue;
            const read = databaseText(path);
            return typeof read === "string" ? databaseIn(path, read, file) : path + " " + read.problem;
        }
        if (dirname(dir) === dir)
            return undefined;
    }
}
/** The most bytes a compilation database pdd-kit reads may hold: one past it is refused, never read into memory. */
const databaseLimit = 256 * 1024 * 1024;
/**
 * The bytes of the compilation database at `path`, with its status after they were read, or why they can't be read:
 * through one open file that waits on no writer (a FIFO opens at once), only when that file is a regular one, only when
 * it holds at most `databaseLimit` bytes, and only when nothing wrote it while it was read. So a database that isn't a
 * file never blocks the reading, and one too large is never read whole.
 */
function databaseBytes(path) {
    let fd;
    try {
        fd = openSync(path, constants.O_RDONLY | (constants.O_NONBLOCK ?? 0));
    }
    catch (error) {
        return { problem: "can't be opened: " + (error instanceof Error ? error.message : String(error)) };
    }
    try {
        const before = fstatSync(fd, { bigint: true });
        if (!before.isFile())
            return { problem: "isn't a regular file, so it can't be read as a compilation database" };
        if (before.size > BigInt(databaseLimit))
            return { problem: "holds " + before.size + " bytes, more than the " + databaseLimit + " a compilation database may hold" };
        // One byte more than the file held, so a file that grows as it is read is seen to.
        const bytes = Buffer.alloc(Number(before.size) + 1);
        let read = 0;
        while (read < bytes.length) {
            const count = readSync(fd, bytes, read, bytes.length - read, null);
            if (count === 0)
                break;
            read += count;
        }
        const after = fstatSync(fd, { bigint: true });
        if (BigInt(read) !== before.size || after.size !== before.size || after.mtimeNs !== before.mtimeNs)
            return { problem: "was written while it was read" };
        return { bytes: bytes.subarray(0, read), stat: after };
    }
    catch (error) {
        // A file whose status or bytes the system can't give (EIO, a file gone from under its descriptor) is one refused.
        return { problem: "can't be read: " + (error instanceof Error ? error.message : String(error)) };
    }
    finally {
        try {
            closeSync(fd);
        }
        catch {
            // What was read, or why not, is already decided; a descriptor that won't close changes neither.
        }
    }
}
/** The text of the compilation database at `path`, read as `databaseBytes` reads it, or why it can't be read. */
function databaseText(path) {
    const read = databaseBytes(path);
    return "problem" in read ? read : read.bytes.toString("utf8");
}
/**
 * The command the compilation database at `path`, which holds `text`, gives the absolute `file`, or why it gives none:
 * a compile_commands.json's one entry for it, or compile_flags.txt's flags.
 */
function databaseIn(path, text, file) {
    const dir = dirname(path);
    // One flag a line, as clang's FixedCompilationDatabase reads it: split at each line feed, the whitespace around each
    // trimmed, a blank line left out. Its program is "clang-tool", with no driver mode of its own, and the file follows.
    if (basename(path) === "compile_flags.txt")
        return databaseEntry(path, dir, undefined, text.split("\n").map(line => line.replace(/^[ \t\n\v\f\r]+|[ \t\n\v\f\r]+$/g, "")).filter(Boolean), file);
    let entries;
    try {
        entries = JSON.parse(text);
    }
    catch (error) {
        return path + " can't be read: " + (error instanceof Error ? error.message : String(error));
    }
    const mine = (Array.isArray(entries) ? entries : []).filter(entry => typeof entry.file === "string" && resolve(entry.directory ?? dir, entry.file) === file);
    if (mine.length !== 1)
        return path + " has " + (mine.length ? "more than one entry" : "no entry") + " for " + file + ", so PAL has no single command for it";
    const entry = mine[0];
    const argv = Array.isArray(entry.arguments) ? entry.arguments : shellWords(entry.command ?? "");
    return databaseEntry(path, resolve(dir, entry.directory ?? "."), argv[0] ?? "", argv.slice(1), file);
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
    'const { closeSync, constants, existsSync, fstatSync, openSync, readFileSync, readSync } = require("node:fs");',
    "const databaseLimit = " + databaseLimit + ";",
    'const { spawnSync } = require("node:child_process");',
    'const { basename, dirname, join, resolve } = require("node:path");',
    shellWords.toString(),
    withoutOutput.toString(),
    driverMode.toString(),
    programTarget.toString(),
    palSpelled.toString(),
    databaseEntry.toString(),
    databaseIn.toString(),
    databaseBytes.toString(),
    databaseText.toString(),
    databaseLookup.toString(),
    compiledInput.toString(),
    // Given a database and the check's own copy of it, the copy is read in its place, and no other database is looked for.
    "const [file, input, clang, database, copy] = process.argv.slice(2);",
    "const found = database === undefined ? databaseLookup(file) : databaseIn(database, readFileSync(copy, \"utf8\"), resolve(file));",
    'if (typeof found === "string") { console.error(found); process.exit(2); }',
    // A command the reader can't rebuild as clang reads it stops here, before any clang runs on it or any flag of it is printed.
    'if (found !== undefined && found.problem !== undefined) { console.error(found.database + "\'s command for " + file + " can\'t be read as PAL reads it: " + found.problem); process.exit(2); }',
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
/** The lines every database script starts with: Node.js's own modules, and `databaseBytes` with its limit. */
const databaseReading = () => [
    'const { closeSync, constants, fstatSync, openSync, readFileSync, readSync, writeFileSync } = require("node:fs");',
    "const databaseLimit = " + databaseLimit + ";",
    databaseBytes.toString(),
];
/**
 * The script that copies a compilation database, its first argument, into the check's own file, its second, read once
 * as `databaseBytes` reads it, with the file's identity beside the copy in `.id` (its device, inode, size and
 * modification time, as the open file had them) and in `.path` the path as Node.js was given it, which on Windows is
 * the native one the shell translated, so the database is opened by the same path each time.
 */
const databaseCopyScript = () => [
    ...databaseReading(),
    "const [path, copy] = process.argv.slice(2);",
    "const found = databaseBytes(path);",
    'if ("problem" in found) { console.error(path + " " + found.problem); process.exit(2); }',
    'writeFileSync(copy, found.bytes, { flag: "wx", mode: 0o600 });',
    'writeFileSync(copy + ".id", [found.stat.dev, found.stat.ino, found.stat.size, found.stat.mtimeNs].join(" ") + "\\n", { flag: "wx", mode: 0o600 });',
    'writeFileSync(copy + ".path", path, { flag: "wx", mode: 0o600 });',
].join("\n");
/**
 * The script that says whether each compilation database the check read, one a line of its first argument, the k-th
 * copied to `<second argument>/k`, is still the very file the check read: read as the copy was, by the path its copy was
 * taken from (`k.path`), with the same bytes and the same device, inode, size and modification time. Each that isn't
 * prints why.
 */
const databaseSameScript = () => [
    ...databaseReading(),
    "const [list, folder] = process.argv.slice(2);",
    "let changed = false;",
    'readFileSync(list, "utf8").split("\\n").filter(Boolean).forEach((_, index) => {',
    '  const copy = folder + "/" + (index + 1);',
    '  const path = readFileSync(copy + ".path", "utf8");',
    "  const found = databaseBytes(path);",
    '  const why = "problem" in found ? "it " + found.problem'
        + ' : !found.bytes.equals(readFileSync(copy)) ? "its bytes differ from the ones the check read"'
        + ' : [found.stat.dev, found.stat.ino, found.stat.size, found.stat.mtimeNs].join(" ") !== readFileSync(copy + ".id", "utf8").trim() ? "it is another file, or the same one written again (its device, inode, size or modification time differ)"'
        + " : undefined;",
    '  if (why !== undefined) { console.error(path + " isn\'t the file pulse-c\'s check read: " + why); changed = true; }',
    "});",
    "process.exit(changed ? 2 : 0);",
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
/**
 * clang's AST, as JSON, of C that `palPreprocessor` printed, read from the standard input: the clang PAL is built with, in
 * the database's driver mode, with the command's flags and `-fno-builtin` as PAL has them, reading the input as C already
 * preprocessed, so the AST is of exactly the text given. The preprocessor's own flags (`-I`, `-D`, `-include`) have
 * nothing left to do.
 */
function palAst(command, database, cwd) {
    return {
        argv: [
            palClang(command), ...database?.mode === undefined ? [] : [database.mode], "-fno-builtin", ...database?.flags ?? [],
            "-x", "cpp-output", "-fsyntax-only", "-Wno-unused-command-line-argument", "-Xclang", "-ast-dump=json", "-",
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
const showCommand = (argv) => argv.map(shellQuote).join(" ");
/** The last lines of a command's error output, on one line, as printedTail prints them: a message quotes it. */
const errorTail = (ran) => printedTail((ran.stderr || ran.stdout).trim().split("\n").slice(-3).join(" "));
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
return { palArgvFile, runCommand, readPalCommand, databaseCommand, databaseLookup, databaseLimit, databaseBytes, databaseText, databaseIn, databaseScript, databaseCopyScript, databaseSameScript, driverInput, palPreprocessor, palAst, buildCommand, showCommand, errorTail, objectSymbols, preprocessProbe };
})();

// backends/pulse-c/pal-annotation-rules.ts
const module_backends_pulse_c_pal_annotation_rules = (() => {
/**
 * How pulse-c's trust gate reads pal.h's annotations in the tokens of a preprocessed C file: which tokens start a PAL
 * annotation, which tokens are left when those annotations are taken out, and where PAL's assert reads as C's. Each
 * token arrives as its text and kind, and `values` holds, at a string literal's index, the value that literal holds, its
 * escapes read; the rules read it there and nowhere else. The caller keeps each token's file and line, and puts back the
 * tokens a plan names.
 *
 * `stringsFrom`, `palValue`, `closeFrom`, `palListFrom`, `gnuGroupEnd`, `digitsStartFrom`, `wordCharsFrom`,
 * `isAnchorName`, `anchorFollows`, `c23GroupEnd`, `statementEnd` and `strippedFrom` are the specification. Those that
 * recurse do so over the tokens or a name, so they run only in this file's proofs and tests; the loops below them
 * compute the same.
 */
/** The text of the token at `i`, or "" past the last token. */
//@ pure
function textAt(tokens, i) {
    //@ type i nat
    // Note: a call is the function itself, which the proofs of the functions that call it rely on.
    //@ ensures \result === textAt(tokens, i)
    const one = tokens.slice(i, i + 1);
    return one.length > 0 ? one[0].text : "";
}
/** The kind of the token at `i`, or "" past the last token. */
//@ pure
function kindAt(tokens, i) {
    //@ type i nat
    // Note: a call is the function itself, which the proofs of the functions that call it rely on.
    //@ ensures \result === kindAt(tokens, i)
    const one = tokens.slice(i, i + 1);
    return one.length > 0 ? one[0].kind : "";
}
/** The value at `i` of `values`, or "" past its end. */
//@ pure
function valueAt(values, i) {
    //@ type i nat
    // Note: a call is the function itself, which the proofs of the functions that call it rely on.
    //@ ensures \result === valueAt(values, i)
    const one = values.slice(i, i + 1);
    return one.length > 0 ? one[0] : "";
}
/** The texts of the tokens from `from` up to `to`, joined by single spaces. The callers join at most five. */
//@ pure
function joinedTexts(tokens, from, to) {
    //@ type from nat
    //@ type to nat
    // Note: a call is the function itself, which the proofs of the functions that call it rely on.
    //@ ensures \result === joinedTexts(tokens, from, to)
    //@ decreases to - from
    if (from >= to || from >= tokens.length)
        return "";
    if (from + 1 >= to || from + 1 >= tokens.length)
        return textAt(tokens, from);
    return textAt(tokens, from) + " " + joinedTexts(tokens, from + 1, to);
}
/** The values of the string literals from `i` on, adjacent ones joined as the compiler joins them, or "" when none is there. */
//@ pure
function stringsFrom(tokens, values, i) {
    //@ type i nat
    //@ decreases tokens.length - i
    if (i < tokens.length && i < values.length && kindAt(tokens, i) === "string")
        return valueAt(values, i) + stringsFrom(tokens, values, i + 1);
    return "";
}
/** Whether an annotation's string is one PAL reads: it starts with `pal-`. */
//@ pure
function isPalValue(value) {
    // Note: a call is the function itself, which the proofs of the functions that call it rely on.
    //@ ensures \result === isPalValue(value)
    return value.slice(0, 4) === "pal-";
}
/** The string of the PAL annotation at `at`, `annotate (` or `__annotate__ (` and string literals starting with `pal-`, or "" when none is there. */
//@ pure
function palValue(tokens, values, at) {
    //@ type at nat
    if (textAt(tokens, at) !== "annotate" && textAt(tokens, at) !== "__annotate__")
        return "";
    if (textAt(tokens, at + 1) !== "(")
        return "";
    return isPalValue(stringsFrom(tokens, values, at + 2)) ? stringsFrom(tokens, values, at + 2) : "";
}
/**
 * The index of the bracket that closes the brackets open at `i`, `depth` of them, counting every kind of bracket alike,
 * or 0 when none does. Read from a bracket with `depth` 0, a closing bracket is never at 0.
 */
//@ pure
function closeFrom(tokens, i, depth) {
    //@ type i nat
    //@ type \result nat
    //@ decreases tokens.length - i
    if (i >= tokens.length)
        return 0;
    const text = textAt(tokens, i);
    if (text === "(" || text === "[" || text === "{")
        return closeFrom(tokens, i + 1, depth + 1);
    if (text === ")" || text === "]" || text === "}") {
        if (depth === 1)
            return i;
        return closeFrom(tokens, i + 1, depth - 1);
    }
    return closeFrom(tokens, i + 1, depth);
}
/** Where the annotation of the attribute at `index` starts: after `clang ::` in C23's attribute, at `index` in GNU's. */
//@ pure
function itemStart(index, isC23) {
    //@ type index nat
    //@ type \result nat
    // Note: a call is the function itself, which the proofs of the functions that call it rely on.
    //@ ensures \result === itemStart(index, isC23)
    return isC23 ? index + 2 : index;
}
/**
 * Whether the attribute list from `index` up to `to` holds only PAL annotations, each with its arguments and a comma
 * between two of them: pal.h's annotations, which carry the contract and are nothing in a build. `isC23` reads C23's
 * `clang::annotate` or `__clang__::annotate`.
 */
//@ pure
function palListFrom(tokens, values, index, to, isC23) {
    //@ type index nat
    //@ type to nat
    //@ decreases to - index
    if (index >= to)
        return true;
    if (isC23 && textAt(tokens, index) !== "clang" && textAt(tokens, index) !== "__clang__")
        return false;
    if (isC23 && textAt(tokens, index + 1) !== "::")
        return false;
    if (palValue(tokens, values, itemStart(index, isC23)) === "")
        return false;
    const close = closeFrom(tokens, itemStart(index, isC23) + 1, 0);
    // A close at or before the item's start is none: its brackets don't close.
    if (close <= index || close >= to)
        return false;
    if (close + 1 >= to)
        return palListFrom(tokens, values, close + 1, to, isC23);
    if (textAt(tokens, close + 1) !== ",")
        return false;
    return palListFrom(tokens, values, close + 2, to, isC23);
}
/** Where the GNU attribute `__attribute__((…))` or `__attribute((…))` at `at` ends when it holds only PAL annotations: its last `)`, or 0. */
//@ pure
function gnuGroupEnd(tokens, values, at) {
    //@ type at nat
    //@ type \result nat
    if (textAt(tokens, at) !== "__attribute__" && textAt(tokens, at) !== "__attribute")
        return 0;
    if (textAt(tokens, at + 1) !== "(" || textAt(tokens, at + 2) !== "(")
        return 0;
    const inner = closeFrom(tokens, at + 2, 0);
    const outer = closeFrom(tokens, at + 1, 0);
    return outer === inner + 1 && at + 3 < inner && palListFrom(tokens, values, at + 3, inner, false) ? outer : 0;
}
/** Whether `c` is one character of a word as `\w` reads it: an ASCII letter, a digit or `_`. */
//@ pure
function isAnchorWordChar(c) {
    // Note: a call is the function itself, which the proofs of the functions that call it rely on.
    //@ ensures \result === isAnchorWordChar(c)
    return c.length === 1 && "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_".indexOf(c) >= 0;
}
/** Whether `c` is one ASCII digit, as `\d` reads it. */
//@ pure
function isAnchorDigit(c) {
    // Note: a call is the function itself, which the proofs of the functions that call it rely on.
    //@ ensures \result === isAnchorDigit(c)
    return c.length === 1 && "0123456789".indexOf(c) >= 0;
}
/** Where the run of digits that ends at `e` starts: `e` when the character before `e` is no digit. */
//@ pure
function digitsStartFrom(s, e) {
    //@ type e nat
    //@ type \result nat
    //@ decreases e
    if (e > 0 && isAnchorDigit(s.slice(e - 1, e)))
        return digitsStartFrom(s, e - 1);
    return e;
}
/** Whether every character of `s` from `k` up to `end` is a word character. */
//@ pure
function wordCharsFrom(s, k, end) {
    //@ type k nat
    //@ type end nat
    //@ decreases end - k
    if (k >= end)
        return true;
    if (!isAnchorWordChar(s.slice(k, k + 1)))
        return false;
    return wordCharsFrom(s, k + 1, end);
}
/** Whether `s` names one of pal.h's anchor functions, as `/^__pal_\w+_anchor_\d+$/` reads it. */
//@ pure
function isAnchorName(s) {
    // The anchor name rule accepts a name exactly when it is the anchor prefix, then one or more word characters, then the anchor infix, then one or more digits
    //@ ensures \result <==> exists(w: string, exists(d: string, s === "__pal_" + w + "_anchor_" + d && w.length >= 1 && forall(k: nat, k < w.length ==> isAnchorWordChar(w.slice(k, k + 1))) && d.length >= 1 && forall(k: nat, k < d.length ==> isAnchorDigit(d.slice(k, k + 1)))))
    const d = digitsStartFrom(s, s.length);
    if (d >= s.length || d < 15)
        return false;
    if (s.slice(0, 6) !== "__pal_" || s.slice(d - 8, d) !== "_anchor_")
        return false;
    return wordCharsFrom(s, 6, d - 8);
}
/** Whether the tokens after `at` are the anchor function pal.h puts after a C23 annotation: `void __pal_…_anchor_N ( void ) { }`. */
//@ pure
function anchorFollows(tokens, at) {
    //@ type at nat
    return textAt(tokens, at + 1) === "void" && isAnchorName(textAt(tokens, at + 2)) && joinedTexts(tokens, at + 3, at + 8) === "( void ) { }";
}
/**
 * Where the C23 attribute `[[…]]` at `at` ends when it holds only PAL annotations: its last `]`, or the anchor function's
 * last `}` when one follows it; 0 when it holds anything else.
 */
//@ pure
function c23GroupEnd(tokens, values, at) {
    //@ type at nat
    //@ type \result nat
    if (textAt(tokens, at) !== "[" || textAt(tokens, at + 1) !== "[")
        return 0;
    const inner = closeFrom(tokens, at + 1, 0);
    const outer = closeFrom(tokens, at, 0);
    if (outer !== inner + 1 || at + 2 >= inner || !palListFrom(tokens, values, at + 2, inner, true))
        return 0;
    return anchorFollows(tokens, outer) ? outer + 7 : outer;
}
/**
 * Where the statement pal.h's `_assert` or `_ghost_stmt` makes at `at` ends, `( { __attribute__((annotate("pal-assert",
 * …))) { } } )` or the same with `pal-ghost-stmt`: its last `)`, or 0 when none is there.
 */
//@ pure
function statementEnd(tokens, values, at) {
    //@ type at nat
    //@ type \result nat
    if (textAt(tokens, at) !== "(" || textAt(tokens, at + 1) !== "{")
        return 0;
    const group = gnuGroupEnd(tokens, values, at + 2);
    if (group === 0)
        return 0;
    if (palValue(tokens, values, at + 5) !== "pal-assert" && palValue(tokens, values, at + 5) !== "pal-ghost-stmt")
        return 0;
    return joinedTexts(tokens, group + 1, group + 5) === "{ } } )" ? group + 4 : 0;
}
/** The plan's entry naming the token at `i`: its index. */
//@ pure
function entryOf(i) {
    // Note: a call is the function itself, which the proofs of the functions that call it rely on.
    //@ ensures \result === entryOf(i)
    return i;
}
/**
 * The plan for the tokens from `i` on, read left to right: a PAL statement is named by its first token's index alone, a
 * GNU or C23 attribute that holds only PAL annotations is left out (with the anchor function after a C23 one), and
 * every other token is named by its index.
 */
//@ pure
function strippedFrom(tokens, values, i) {
    //@ type i nat
    //@ decreases tokens.length - i
    if (i >= tokens.length)
        return [];
    const statement = statementEnd(tokens, values, i);
    if (statement > i)
        return [entryOf(i)].concat(strippedFrom(tokens, values, statement + 1));
    const gnu = gnuGroupEnd(tokens, values, i);
    if (gnu > i)
        return strippedFrom(tokens, values, gnu + 1);
    const c23 = c23GroupEnd(tokens, values, i);
    if (c23 > i)
        return strippedFrom(tokens, values, c23 + 1);
    return [entryOf(i)].concat(strippedFrom(tokens, values, i + 1));
}
/** The values of the string literals from `at` on, joined: `stringsFrom`, as a loop. */
function stringsAt(tokens, values, at) {
    //@ type at nat
    //@ type i nat
    //@ ensures \result === stringsFrom(tokens, values, at)
    let value = "";
    let i = at;
    let more = true;
    while (more && i < tokens.length) {
        //@ invariant more ==> value + stringsFrom(tokens, values, i) === stringsFrom(tokens, values, at)
        //@ invariant !more ==> value === stringsFrom(tokens, values, at)
        //@ decreases tokens.length - i + (more ? 1 : 0)
        const kind = kindAt(tokens, i);
        if (i < values.length && kind === "string") {
            value = value + valueAt(values, i);
            i = i + 1;
        }
        else
            more = false;
    }
    return value;
}
/** The string of the PAL annotation at `at`, or "" when none is there. */
function palAnnotationAt(tokens, values, at) {
    //@ type at nat
    // A token starts a PAL annotation exactly when it is an annotate keyword, an opening parenthesis follows, and the string literals after that join to a value that starts with pal-
    //@ ensures \result === ((textAt(tokens, at) === "annotate" || textAt(tokens, at) === "__annotate__") && textAt(tokens, at + 1) === "(" && isPalValue(stringsFrom(tokens, values, at + 2)) ? stringsFrom(tokens, values, at + 2) : "")
    //@ ensures \result === palValue(tokens, values, at)
    if (textAt(tokens, at) !== "annotate" && textAt(tokens, at) !== "__annotate__")
        return "";
    if (textAt(tokens, at + 1) !== "(")
        return "";
    const value = stringsAt(tokens, values, at + 2);
    return isPalValue(value) ? value : "";
}
/** The index of the bracket that closes the one at `at`, or 0 when none does: `closeFrom` from `at`, as a loop. */
function closingAt(tokens, at) {
    //@ type at nat
    //@ type i nat
    //@ type close nat
    //@ type \result nat
    //@ ensures \result === closeFrom(tokens, at, 0)
    //@ ensures \result >= 0
    let found = false;
    let close = 0;
    // The brackets opened and closed since `at`: the ones still open are the first less the second.
    let opened = 0;
    let closed = 0;
    let i = at;
    while (!found && i < tokens.length) {
        //@ invariant !found ==> close === 0 && closeFrom(tokens, i, opened - closed) === closeFrom(tokens, at, 0)
        //@ invariant found ==> close === closeFrom(tokens, at, 0)
        //@ decreases tokens.length - i
        const text = textAt(tokens, i);
        if (text === "(" || text === "[" || text === "{")
            opened = opened + 1;
        else if (text === ")" || text === "]" || text === "}") {
            if (opened === closed + 1) {
                found = true;
                close = i;
            }
            closed = closed + 1;
        }
        i = i + 1;
    }
    return close;
}
/** Whether the attribute list from `from` up to `to` holds only PAL annotations: `palListFrom`, as a loop. */
function palListAt(tokens, values, from, to, isC23) {
    //@ type from nat
    //@ type to nat
    //@ type index nat
    //@ type next nat
    //@ ensures \result === palListFrom(tokens, values, from, to, isC23)
    let listed = true;
    let index = from;
    let more = index < to;
    while (more) {
        //@ invariant more === (listed && index < to)
        //@ invariant (listed && palListFrom(tokens, values, index, to, isC23)) === palListFrom(tokens, values, from, to, isC23)
        //@ decreases to - index
        let next = index;
        if (!isC23 || (textAt(tokens, index) === "clang" || textAt(tokens, index) === "__clang__") && textAt(tokens, index + 1) === "::") {
            const item = itemStart(index, isC23);
            const value = palAnnotationAt(tokens, values, item);
            if (value !== "") {
                const close = closingAt(tokens, item + 1);
                if (close > index && close < to && (close + 1 >= to || textAt(tokens, close + 1) === ",")) {
                    if (close + 1 < to)
                        next = close + 2;
                    else
                        next = close + 1;
                }
            }
        }
        if (next === index) {
            listed = false;
            index = to;
        }
        else
            index = next;
        more = listed && index < to;
    }
    return listed;
}
/** Where the GNU attribute at `at` ends when it holds only PAL annotations, or 0: `gnuGroupEnd`, with its scans as loops. */
function gnuGroupEndAt(tokens, values, at) {
    //@ type at nat
    //@ type \result nat
    //@ ensures \result === gnuGroupEnd(tokens, values, at)
    if (textAt(tokens, at) !== "__attribute__" && textAt(tokens, at) !== "__attribute")
        return 0;
    if (textAt(tokens, at + 1) !== "(" || textAt(tokens, at + 2) !== "(")
        return 0;
    const inner = closingAt(tokens, at + 2);
    const outer = closingAt(tokens, at + 1);
    if (outer !== inner + 1 || at + 3 >= inner)
        return 0;
    const listed = palListAt(tokens, values, at + 3, inner, false);
    return listed ? outer : 0;
}
/** Where the run of digits that ends `s` starts: `digitsStartFrom` from the end, as a loop. */
function digitsStart(s) {
    //@ type e nat
    //@ type \result nat
    //@ ensures \result === digitsStartFrom(s, s.length)
    //@ ensures \result >= 0
    let e = s.length;
    let digit = e > 0 && isAnchorDigit(s.slice(e - 1, e));
    while (e > 0 && digit) {
        //@ invariant digit === (e > 0 && isAnchorDigit(s.slice(e - 1, e)))
        //@ invariant digitsStartFrom(s, e) === digitsStartFrom(s, s.length)
        //@ decreases e
        e = e - 1;
        digit = e > 0 && isAnchorDigit(s.slice(e - 1, e));
    }
    return e;
}
/** Whether every character of `s` from `k` up to `end` is a word character: `wordCharsFrom`, as a loop. */
function allWordChars(s, k, end) {
    //@ type k nat
    //@ type end nat
    //@ type j nat
    //@ ensures \result === wordCharsFrom(s, k, end)
    let all = true;
    let j = k;
    while (all && j < end) {
        //@ invariant (all && wordCharsFrom(s, j, end)) === wordCharsFrom(s, k, end)
        //@ decreases end - j
        if (!isAnchorWordChar(s.slice(j, j + 1)))
            all = false;
        j = j + 1;
    }
    return all;
}
/** Whether `s` names one of pal.h's anchor functions: `isAnchorName`, with its scans as loops. */
function anchorNameAt(s) {
    //@ ensures \result === isAnchorName(s)
    const d = digitsStart(s);
    if (d >= s.length || d < 15)
        return false;
    if (s.slice(0, 6) !== "__pal_" || s.slice(d - 8, d) !== "_anchor_")
        return false;
    return allWordChars(s, 6, d - 8);
}
/** Whether pal.h's anchor function follows `at`: `anchorFollows`, with its scans as loops. */
function anchorFollowsAt(tokens, at) {
    //@ type at nat
    //@ ensures \result === anchorFollows(tokens, at)
    if (textAt(tokens, at + 1) !== "void")
        return false;
    const named = anchorNameAt(textAt(tokens, at + 2));
    return named && joinedTexts(tokens, at + 3, at + 8) === "( void ) { }";
}
/** Where the C23 attribute at `at` ends when it holds only PAL annotations, or 0: `c23GroupEnd`, with its scans as loops. */
function c23GroupEndAt(tokens, values, at) {
    //@ type at nat
    //@ type \result nat
    //@ ensures \result === c23GroupEnd(tokens, values, at)
    if (textAt(tokens, at) !== "[" || textAt(tokens, at + 1) !== "[")
        return 0;
    const inner = closingAt(tokens, at + 1);
    const outer = closingAt(tokens, at);
    if (outer !== inner + 1 || at + 2 >= inner)
        return 0;
    const listed = palListAt(tokens, values, at + 2, inner, true);
    if (!listed)
        return 0;
    const anchored = anchorFollowsAt(tokens, outer);
    return anchored ? outer + 7 : outer;
}
/** Where the PAL statement at `at` ends, or 0: `statementEnd`, with its scans as loops. */
function statementEndAt(tokens, values, at) {
    //@ type at nat
    //@ type \result nat
    //@ ensures \result === statementEnd(tokens, values, at)
    if (textAt(tokens, at) !== "(" || textAt(tokens, at + 1) !== "{")
        return 0;
    const group = gnuGroupEndAt(tokens, values, at + 2);
    if (group === 0)
        return 0;
    const value = palAnnotationAt(tokens, values, at + 5);
    if (value !== "pal-assert" && value !== "pal-ghost-stmt")
        return 0;
    return joinedTexts(tokens, group + 1, group + 5) === "{ } } )" ? group + 4 : 0;
}
/**
 * The plan that takes pal.h's annotations out of `tokens`, so they read as a build reads them: the indexes of the tokens
 * that stay, in order. Each GNU or C23 attribute that holds only PAL annotations is left out, with the anchor function
 * pal.h puts after a C23 one, and the statement `_assert` or `_ghost_stmt` makes is named by its first token's index
 * alone, where the caller puts the `((void)0)` it is in a build: the one index in the plan whose `statementEndAt` is
 * past it.
 */
function strippedPlan(tokens, values) {
    //@ type i nat
    // The stripping plan lists, in increasing order, the index of each token outside every PAL annotation group and PAL statement, and the first index of each PAL statement
    //@ ensures \result === strippedFrom(tokens, values, 0)
    //@ ensures forall(k: nat, k < \result.length ==> \result[k] >= 0 && \result[k] < tokens.length)
    //@ ensures forall(k: nat, k + 1 < \result.length ==> \result[k] < \result[k + 1])
    const kept = [];
    let i = 0;
    while (i < tokens.length) {
        //@ invariant kept.concat(strippedFrom(tokens, values, i)) === strippedFrom(tokens, values, 0)
        //@ decreases tokens.length - i
        const statement = statementEndAt(tokens, values, i);
        if (statement > i) {
            kept.push(i);
            i = statement + 1;
        }
        else {
            const gnu = gnuGroupEndAt(tokens, values, i);
            if (gnu > i)
                i = gnu + 1;
            else {
                const c23 = c23GroupEndAt(tokens, values, i);
                if (c23 > i)
                    i = c23 + 1;
                else {
                    kept.push(i);
                    i = i + 1;
                }
            }
        }
    }
    return kept;
}
/** Whether the token at `i` is the `__pal_c_assert` pal.h gives PAL, called: the trust gate reads it as `assert`. */
//@ pure
function palAssertAt(tokens, i) {
    //@ type i nat
    // PAL's assert reads as C's assert exactly at a PAL assert token that an opening parenthesis follows
    //@ ensures \result <==> (textAt(tokens, i) === "__pal_c_assert" && textAt(tokens, i + 1) === "(")
    return textAt(tokens, i) === "__pal_c_assert" && textAt(tokens, i + 1) === "(";
}
// The spot functions: exact answers on small token lists, each proved from the contracts above alone. They live here
// because lsc writes a contract that names a helper of this file into an importing module with those helpers
// unqualified and without their module, so a spot in pal-annotation-rules.test.ts can't build. The refuted spots there
// claim wrong answers from these.
/** A token that isn't a string literal. */
//@ pure
function word(text) {
    // Note: a call is the function itself, which the spots' proofs rely on.
    //@ ensures \result === word(text)
    return { text: text, kind: "identifier" };
}
/** A string literal that holds `value`, written with no escape. */
//@ pure
function literal(value) {
    // Note: a call is the function itself, which the spots' proofs rely on.
    //@ ensures \result === literal(value)
    return { text: "\"" + value + "\"", kind: "string" };
}
/** The values of `tokens`' string literals from `i` on, written with no escape, and "" for every other token. */
//@ pure
function quotedValuesFrom(tokens, i) {
    //@ type i nat
    //@ decreases tokens.length - i
    if (i >= tokens.length)
        return [];
    const text = tokens[i].text;
    const value = tokens[i].kind === "string" && text.length >= 2 ? text.slice(1, text.length - 1) : "";
    return [value].concat(quotedValuesFrom(tokens, i + 1));
}
/** The values of `tokens`' string literals, written with no escape, at their indexes, and "" at every other token's. */
//@ pure
function quotedValues(tokens) {
    // Note: a call is the function itself, which the spots' proofs rely on.
    //@ ensures \result === quotedValues(tokens)
    return quotedValuesFrom(tokens, 0);
}
// pdd_spot: annotate, a parenthesis and a string starting with pal- read as that annotation.
//@ ensures \result === "pal-requires"
function spotAnnotation() {
    const tokens = [word("annotate"), word("("), literal("pal-requires"), word(")")];
    return palAnnotationAt(tokens, quotedValues(tokens), 0);
}
// pdd_spot: __annotate__ reads the same, its adjacent strings joined.
//@ ensures \result === "pal-ensures"
function spotJoinedStrings() {
    const tokens = [word("__annotate__"), word("("), literal("pal-"), literal("ensures"), word(","), word("1"), word(")")];
    return palAnnotationAt(tokens, quotedValues(tokens), 0);
}
// pdd_spot: an empty stretch of tokens joins to no text.
//@ ensures \result === ""
function spotJoinedTextsEmpty() {
    return joinedTexts([word("a")], 0, 0);
}
// pdd_spot: an annotation whose string doesn't start with pal- is none of PAL's.
//@ ensures \result === ""
function spotOtherAnnotation() {
    const tokens = [word("annotate"), word("("), literal("hot"), word(")")];
    return palAnnotationAt(tokens, quotedValues(tokens), 0);
}
// pdd_spot: annotate without its parenthesis is no annotation.
//@ ensures \result === ""
function spotAnnotateWithoutParenthesis() {
    const tokens = [word("annotate"), literal("pal-requires")];
    return palAnnotationAt(tokens, quotedValues(tokens), 0);
}
// pdd_spot: pal.h's anchor name reads as one.
//@ ensures \result === true
function spotAnchorName() {
    return anchorNameAt("__pal_requires_anchor_12");
}
// pdd_spot: an anchor name whose word holds A, Z, a, z, 0, 9 and _ and whose counter holds 0 and 9 reads as one.
//@ ensures \result === true
function spotAnchorNameEdgeCharacters() {
    return anchorNameAt("__pal_AZaz09__anchor_09");
}
// pdd_spot: an anchor name with no word between __pal_ and _anchor_ doesn't.
//@ ensures \result === false
function spotAnchorNameWithoutWord() {
    return anchorNameAt("__pal__anchor_1");
}
// pdd_spot: an anchor name that ends in a letter doesn't.
//@ ensures \result === false
function spotAnchorNameEndingInLetter() {
    return anchorNameAt("__pal_x_anchor_1a");
}
// pdd_spot: a name that starts _pal_ rather than __pal_ is no anchor name.
//@ ensures \result === false
function spotAnchorNameWithoutPrefix() {
    return anchorNameAt("_pal__x_anchor_1");
}
// pdd_spot: a name with no _anchor_ before its digits is no anchor name.
//@ ensures \result === false
function spotAnchorNameWithoutInfix() {
    return anchorNameAt("__pal_x_other__1");
}
// pdd_spot: a name whose word holds a dash is no anchor name.
//@ ensures \result === false
function spotAnchorNameWithDash() {
    return anchorNameAt("__pal_x-y_anchor_1");
}
// pdd_spot: a name with no digits after _anchor_ is no anchor name.
//@ ensures \result === false
function spotAnchorNameWithoutDigits() {
    return anchorNameAt("__pal_x_anchor_");
}
// pdd_spot: a GNU attribute holding only a PAL annotation goes, and the declaration around it stays.
//@ ensures \result === [0, 10, 11]
function spotGnuAttributeGoes() {
    const tokens = [word("int"), word("__attribute__"), word("("), word("("), word("annotate"), word("("), literal("pal-requires"), word(")"), word(")"), word(")"), word("f"), word(";")];
    return strippedPlan(tokens, quotedValues(tokens));
}
// pdd_spot: a GNU attribute holding two PAL annotations goes whole.
//@ ensures \result === [14]
function spotTwoAnnotationsGo() {
    const tokens = [word("__attribute__"), word("("), word("("), word("annotate"), word("("), literal("pal-requires"), word(")"), word(","), word("annotate"), word("("), literal("pal-ensures"), word(")"), word(")"), word(")"), word("x")];
    return strippedPlan(tokens, quotedValues(tokens));
}
// pdd_spot: a GNU attribute mixing a PAL annotation with another attribute stays whole.
//@ ensures \result === [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]
function spotMixedAttributeStays() {
    const tokens = [word("__attribute__"), word("("), word("("), word("annotate"), word("("), literal("pal-requires"), word(")"), word(","), word("noinline"), word(")"), word(")")];
    return strippedPlan(tokens, quotedValues(tokens));
}
// pdd_spot: a GNU attribute whose brackets never close stays whole.
//@ ensures \result === [0, 1, 2, 3, 4, 5, 6, 7]
function spotUnclosedAttributeStays() {
    const tokens = [word("__attribute__"), word("("), word("("), word("annotate"), word("("), literal("pal-requires"), word(")"), word(")")];
    return strippedPlan(tokens, quotedValues(tokens));
}
// pdd_spot: a C23 attribute holding a PAL annotation goes with the anchor function after it.
//@ ensures \result === [17]
function spotC23AttributeAndAnchorGo() {
    const tokens = [word("["), word("["), word("clang"), word("::"), word("annotate"), word("("), literal("pal-type"), word(")"), word("]"), word("]"), word("void"), word("__pal_type_anchor_7"), word("("), word("void"), word(")"), word("{"), word("}"), word("int")];
    return strippedPlan(tokens, quotedValues(tokens));
}
// pdd_spot: a C23 attribute holding a PAL annotation goes, and a function after it that isn't an anchor stays.
//@ ensures \result === [10, 11, 12, 13, 14, 15, 16]
function spotC23AttributeBeforeFunction() {
    const tokens = [word("["), word("["), word("clang"), word("::"), word("annotate"), word("("), literal("pal-type"), word(")"), word("]"), word("]"), word("void"), word("g"), word("("), word("void"), word(")"), word("{"), word("}")];
    return strippedPlan(tokens, quotedValues(tokens));
}
// pdd_spot: the statement pal.h's _assert makes becomes ((void)0) at its first token, and the semicolon after it stays.
//@ ensures \result === [0, 17]
function spotAssertStatementPlaces() {
    const tokens = [word("("), word("{"), word("__attribute__"), word("("), word("("), word("annotate"), word("("), literal("pal-assert"), word(","), word("1"), word(")"), word(")"), word(")"), word("{"), word("}"), word("}"), word(")"), word(";")];
    return strippedPlan(tokens, quotedValues(tokens));
}
// pdd_spot: of those two entries, the statement's ends at its last ), where the caller puts ((void)0), and the semicolon's ends nowhere.
//@ ensures \result === [16, 0]
function spotAssertStatementEnds() {
    const tokens = [word("("), word("{"), word("__attribute__"), word("("), word("("), word("annotate"), word("("), literal("pal-assert"), word(","), word("1"), word(")"), word(")"), word(")"), word("{"), word("}"), word("}"), word(")"), word(";")];
    const values = quotedValues(tokens);
    return [statementEndAt(tokens, values, 0), statementEndAt(tokens, values, 17)];
}
// pdd_spot: the statement pal.h's _ghost_stmt makes ends at its last ), as _assert's does.
//@ ensures \result === [16, 0]
function spotGhostStatementEnds() {
    const tokens = [word("("), word("{"), word("__attribute__"), word("("), word("("), word("annotate"), word("("), literal("pal-ghost-stmt"), word(","), word("1"), word(")"), word(")"), word(")"), word("{"), word("}"), word("}"), word(")"), word(";")];
    const values = quotedValues(tokens);
    return [statementEndAt(tokens, values, 0), statementEndAt(tokens, values, 17)];
}
// pdd_spot: a statement-shaped block whose attribute holds another PAL annotation is no PAL statement: its attribute goes and the rest stays.
//@ ensures \result === [0, 1, 11, 12, 13, 14, 15]
function spotStatementShapedOtherAnnotation() {
    const tokens = [word("("), word("{"), word("__attribute__"), word("("), word("("), word("annotate"), word("("), literal("pal-requires"), word(")"), word(")"), word(")"), word("{"), word("}"), word("}"), word(")"), word(";")];
    return strippedPlan(tokens, quotedValues(tokens));
}
// pdd_spot: the __attribute spelling of a GNU attribute holding only a PAL annotation goes too.
//@ ensures \result === [9]
function spotShortAttributeSpellingGoes() {
    const tokens = [word("__attribute"), word("("), word("("), word("annotate"), word("("), literal("pal-requires"), word(")"), word(")"), word(")"), word("x")];
    return strippedPlan(tokens, quotedValues(tokens));
}
// pdd_spot: a C23 attribute naming __clang__::annotate goes as clang::annotate does.
//@ ensures \result === [10]
function spotUnderscoredClangGoes() {
    const tokens = [word("["), word("["), word("__clang__"), word("::"), word("annotate"), word("("), literal("pal-type"), word(")"), word("]"), word("]"), word("int")];
    return strippedPlan(tokens, quotedValues(tokens));
}
// pdd_spot: a C23 attribute mixing a PAL annotation with another attribute stays whole.
//@ ensures \result === [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]
function spotC23MixedAttributeStays() {
    const tokens = [word("["), word("["), word("clang"), word("::"), word("annotate"), word("("), literal("pal-type"), word(")"), word(","), word("nodiscard"), word("]"), word("]"), word("int")];
    return strippedPlan(tokens, quotedValues(tokens));
}
// pdd_spot: a GNU attribute with an empty list holds no PAL annotation and stays.
//@ ensures \result === [0, 1, 2, 3, 4, 5]
function spotEmptyAttributeStays() {
    const tokens = [word("__attribute__"), word("("), word("("), word(")"), word(")"), word("x")];
    return strippedPlan(tokens, quotedValues(tokens));
}
// pdd_spot: __pal_c_assert called reads as assert.
//@ ensures \result === true
function spotPalAssert() {
    return palAssertAt([word("__pal_c_assert"), word("("), word("x"), word(")")], 0);
}
// pdd_spot: __pal_c_assert as the last token, never called, doesn't.
//@ ensures \result === false
function spotPalAssertNotCalled() {
    return palAssertAt([word("x"), word("__pal_c_assert")], 1);
}
return { textAt, kindAt, valueAt, joinedTexts, stringsFrom, isPalValue, palValue, closeFrom, itemStart, palListFrom, gnuGroupEnd, isAnchorWordChar, isAnchorDigit, digitsStartFrom, wordCharsFrom, isAnchorName, anchorFollows, c23GroupEnd, statementEnd, entryOf, strippedFrom, stringsAt, palAnnotationAt, closingAt, palListAt, gnuGroupEndAt, digitsStart, allWordChars, anchorNameAt, anchorFollowsAt, c23GroupEndAt, statementEndAt, strippedPlan, palAssertAt, spotAnnotation, spotJoinedStrings, spotJoinedTextsEmpty, spotOtherAnnotation, spotAnnotateWithoutParenthesis, spotAnchorName, spotAnchorNameEdgeCharacters, spotAnchorNameWithoutWord, spotAnchorNameEndingInLetter, spotAnchorNameWithoutPrefix, spotAnchorNameWithoutInfix, spotAnchorNameWithDash, spotAnchorNameWithoutDigits, spotGnuAttributeGoes, spotTwoAnnotationsGo, spotMixedAttributeStays, spotUnclosedAttributeStays, spotC23AttributeAndAnchorGo, spotC23AttributeBeforeFunction, spotAssertStatementPlaces, spotAssertStatementEnds, spotGhostStatementEnds, spotStatementShapedOtherAnnotation, spotShortAttributeSpellingGoes, spotUnderscoredClangGoes, spotC23MixedAttributeStays, spotEmptyAttributeStays, spotPalAssert, spotPalAssertNotCalled };
})();

// backends/pulse-c/preprocessed.ts
const module_backends_pulse_c_preprocessed = (() => {
/**
 * C as a preprocessor printed it with `-E`: its tokens, each with the file and line the preprocessor's line markers
 * give it, and the top-level declarations those tokens make. pulse-c's trust gate reads two such outputs of each C file,
 * one as PAL reads it (clang with C2PULSE and PAL's own flags, the spec headers preincluded) and one as the build
 * compiles it, and compares what PAL proved in them; it finds `_pal_admit` and every other annotation in the first,
 * however a macro spelled it. Declarations are matched by the names they declare, never by the files the line markers
 * name, since a `#line` directive can rename those. It imports only Node's own modules and the repository's own files,
 * since the committed trust gate carries it.
 */
const { palAnnotationAt, palAssertAt, statementEndAt, strippedPlan } = module_backends_pulse_c_pal_annotation_rules;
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
 * The place of each line of a preprocessor's `-E` output, `output`'s line n at index n - 1: the file and line its line
 * markers give, as `preprocessedTokens` reads them; undefined for a line marker itself.
 */
function outputPlaces(output) {
    const places = [];
    let file = "";
    let line = 1;
    for (const text of output.replace(/\r\n/g, "\n").split("\n")) {
        const mark = marker.exec(text);
        if (mark) {
            line = Number(mark[1]);
            file = markerFile(mark[2]);
            places.push(undefined);
            continue;
        }
        places.push({ file, line });
        line++;
    }
    return places;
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
/**
 * The value of each string literal pal-annotation-rules.ts reads, at its index: the literals in the run right after
 * each `annotate (` or `__annotate__ (`, the only ones the rules read and the ones read before, decoded as before;
 * "" at every other index, so no other literal is decoded.
 */
function literalValues(tokens) {
    const values = tokens.map(() => "");
    for (let at = 0; at + 1 < tokens.length; at++) {
        const name = tokens[at].text;
        if ((name !== "annotate" && name !== "__annotate__") || tokens[at + 1].text !== "(")
            continue;
        for (let k = at + 2; tokens[k]?.kind === "string"; k++)
            values[k] = literalValue(tokens[k].text);
    }
    return values;
}
/** Every `annotate` attribute whose string starts with `pal-` in `tokens`, those a `#pragma` line carries included: PAL reads each by that string. */
function palAnnotations(tokens) {
    const found = [];
    const scan = (list) => {
        const values = literalValues(list);
        for (const [index, token] of list.entries()) {
            if (token.kind === "pragma")
                scan(token.pragma ?? []);
            const value = palAnnotationAt(list, values, index);
            if (value !== "")
                found.push({ value, token });
        }
    };
    scan(tokens);
    return found;
}
const synthetic = (texts, at) => texts.map(text => ({ text, kind: /^\d/.test(text) ? "number" : "punctuator", file: at.file, line: at.line }));
/**
 * `tokens` as PAL reads them with pal.h's annotations taken out, so they read as the build reads them: each
 * `__attribute__((annotate("pal-…")))` and `[[clang::annotate("pal-…")]]` goes, with the anchor function pal.h puts after
 * the second (`_include_pulse`, `_let`, `_type`), and the statement `_assert` and `_ghost_stmt` make becomes the
 * `((void)0)` they are in a build, at that statement's file and line. An attribute list that mixes a `pal-` annotation
 * with anything else stays. Which tokens stay is pal-annotation-rules.ts's plan, and each token kept is the one given.
 */
function withoutPalAnnotations(tokens) {
    const kept = [];
    const values = literalValues(tokens);
    for (const at of strippedPlan(tokens, values)) {
        if (statementEndAt(tokens, values, at) > at)
            kept.push(...synthetic(["(", "(", "void", ")", "0", ")"], tokens[at]));
        else
            kept.push(tokens[at]);
    }
    return kept;
}
/** The tokens with each `__pal_c_assert (x)`, the assert pal.h gives PAL, read as `assert (x)`. */
function withPalAssert(tokens) {
    return tokens.map((token, index) => palAssertAt(tokens, index) ? { ...token, text: "assert" } : token);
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
return { preprocessedTokens, outputPlaces, lineDirectives, withLiteralKeys, stringAt, matching, palAnnotations, withoutPalAnnotations, withPalAssert, assertProbeExpression, assertProbeLine, assertProbeSource, assertExpansion, withBuildAssert, topLevelDeclarations, difference, differences, shown };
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
 * - a function a run's C file defines with no module PAL wrote for that definition with a body, which F* verified with
 *   no error and no escape, at the line the definition starts on, in that run, by the name PAL gives it
 *   (`palObligations` reads the definitions from clang's AST of the file); and a module of that kind PAL places in no
 *   file of its run and no header its preprocessor opened;
 * - a module that isn't one of PAL's own kinds (`Func_`, `Global_`, `Struct_`, `Union_`, `Type_`, `Let_`, `Funcptr_`,
 *   `ArrayFill`, `TranslationErrors`), so `_include_pulse` text, however it got into the translation, without its TRUSTED
 *   comment at the place PAL's output gives it; and each `_inline_pulse` PAL's IR shows in a declaration without its
 *   own TRUSTED comment at, or above, that declaration;
 * - and a TRUSTED comment that sits on none of them.
 *
 * The account is a ledger's (src/trust/ledger.ts): each C file of a run is a source, each function it defines an
 * obligation, each proved module evidence, and each finding above a refusal, so only the ledger's verdict says it holds.
 *
 * It imports only Node's own modules and pdd-kit modules that do, since the committed trust gate carries it.
 */
const { pathFrom, realPathAsStored, repositoryPath, shownPath } = module_workflows_lib_repository_paths;
const { leavesFolder } = module_leaves_folder;
const { resolveProgram, spawnProgramSync } = module_program_launch;
const { escapeReport, readFStarMessages, scanFStarSource, tacticAdmit } = module_backends_fstar_kit_report;
const { blankFStar } = module_backends_fstar_kit_fstar_lexer;
const { TrustLedger } = module_trust_ledger;
const { matchTrusted, readSourceText } = module_backends_trust_kit_sites;
const { readClangAst } = module_readers_clang_ast;
const { readDepfile } = module_readers_depfile;
const { readNulList } = module_readers_git_list;
const { symbolClass } = module_readers_nm;
const { buildCommand, databaseCommand, driverInput, errorTail, objectSymbols, palArgvFile, palAst, palPreprocessor, preprocessProbe, readPalCommand, runCommand, showCommand, } = module_backends_pulse_c_build;
const { assertExpansion, assertProbeSource, differences, lineDirectives, palAnnotations, preprocessedTokens, shown, topLevelDeclarations, withBuildAssert, outputPlaces, withLiteralKeys, withPalAssert, withoutPalAnnotations, } = module_backends_pulse_c_preprocessed;
const { printedPath, printedText } = module_workflows_lib_printed_path;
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
/**
 * Whether PAL's generated `text` defines `func_<name>` with a body (emit_palow.rs at the pinned commit): a Pulse `fn`, its
 * signature's lines indented under it and then its body's `{`, or a `let` with its value, each starting a line. The
 * text is read as F*'s lexer reads it (`blankFStar`), so a comment or a string spelling a definition is none.
 */
function definesBody(text, name) {
    const lines = blankFStar(text).split("\n");
    const head = new RegExp(`^(fn|let)(?: rec)? func_${escapeRegex(name)}(?: |$)`);
    for (const [at, line] of lines.entries()) {
        const found = head.exec(line);
        if (found === null)
            continue;
        if (found[1] === "let") {
            // A let's declaration runs to the blank line after it, and its value follows the ` =` its head ends with.
            const end = lines.indexOf("", at);
            if (lines.slice(at, end < 0 ? undefined : end).some(later => later.endsWith(" =")))
                return true;
            continue;
        }
        let next = at + 1;
        while (next < lines.length && /^\s+\S/.test(lines[next]))
            next++;
        if (lines[next] === "{")
            return true;
    }
    return false;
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
        output: palOutput.stdout,
        outputCwd: pal.cwd,
        built: new Set(preprocessedTokens(buildOutput.stdout).map(token => token.text)),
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
/**
 * The prefix PAL gives the TU-local names of each file of a run of more than one, which tells them apart from another
 * file's (src/pass/linkage.rs, `identities` and `prefix`, at the pinned commit): `__pal_tu_`, the 64-bit FNV-1a of the
 * file's real path from the deepest folder all of the run's files are under, its parts joined by `/`, and `_`. A run of
 * one file has none. Undefined when a real path can't be read, as PAL then translates nothing.
 */
function unitPrefixes(files) {
    if (files.length < 2)
        return new Map(files.map(file => [file, ""]));
    let reals;
    try {
        reals = files.map(file => realPathAsStored(file, true));
    }
    catch {
        return undefined;
    }
    let top = dirname(reals[0]);
    for (const real of reals) {
        while (leavesFolder(relative(top, dirname(real)))) {
            if (dirname(top) === top)
                return undefined;
            top = dirname(top);
        }
    }
    const prefixes = new Map();
    for (const [index, real] of reals.entries()) {
        let hash = 0xcbf29ce484222325n;
        for (const byte of Buffer.from(pathFrom(top, real), "utf8"))
            hash = ((hash ^ BigInt(byte)) * 0x100000001b3n) & 0xffffffffffffffffn;
        prefixes.set(files[index], `__pal_tu_${hash.toString(16).padStart(16, "0")}_`);
    }
    return prefixes;
}
/** The name the account gives a run's C file, a source it must account for: the file and the run, since one file can be in two. */
const runSource = (root, run, file) => `${shownPath(root, file)} in run ${run + 1}`;
/** The key of a function a run's C file defines and of the module PAL proved for it: PAL's name for it, the file, the line its definition starts on, and the run. */
const functionKey = (run, file, name, line) => `${name} at ${file}:${line} in run ${run + 1}`;
/** PAL's anchors for pal.h's Pulse blocks, by the start of the name and the annotation pal.h gives each (cpp/impl.cpp's HandleDecl at the pinned commit). */
const palAnchors = [
    ["__pal_include_anchor", "pal-includes"], ["__pal_let_anchor", "pal-let"], ["__pal_let_rec_anchor", "pal-let-rec"],
    ["__pal_letimpure_anchor", "pal-letimpure"], ["__pal_type_anchor", "pal-type"],
];
/**
 * The annotation an annotate attribute names, read from the text clang parsed where it starts: `annotate`,
 * `__annotate__` or a `clang::` one, `(`, a string literal, then `)` when it has no other argument or `,` when it has,
 * with only spaces and tabs between them, so that no other line, which a macro's end or a directive could make other
 * tokens, lies between. Undefined for any other text, a macro or a split string among them: an annotation it can't read
 * exempts no function.
 */
function annotationAt(text, offset) {
    const match = /^(?:(?:clang|_Clang|__clang__)[ \t]*::[ \t]*)?(?:annotate|__annotate__)[ \t]*\([ \t]*"([^"\\\r\n]*)"[ \t]*([),])/.exec(text.subarray(offset, offset + 4096).toString("latin1"));
    return match === null ? undefined : { name: match[1], more: match[2] === "," };
}
/**
 * pulse-c's obligation source: each function a run's C file itself defines, which PAL must have proved, read from
 * clang's AST of the C PAL's preprocessor printed for the file, the very text the account compared with the build's
 * (`palAst` reads it from the standard input), and placed by that text's line markers. Each is keyed by the name PAL
 * gives it (the file's prefix before a TU-local one's in a run of several files, `unitPrefixes`), its file, the line
 * its definition starts on and the run. PAL keeps a declaration only where clang places its start in the file PAL is
 * given (src/pass/prune.rs), and leaves out, by its documentation, only these, each of which prints a SKIP line:
 *
 * - a function `_pal_ignore` marks on every declaration of it, as `isIgnored` in cpp/impl.cpp reads it: an annotate
 *   attribute `pal-ignore` with no argument;
 * - PAL's own anchor for pal.h's `_include_pulse`, `_let`, `_let_rec`, `_letimpure` and `_type` blocks, which it reads
 *   as Pulse: a function of that name with the block's annotation and its two arguments, no parameter, no result, an
 *   empty body, and a name the build's preprocessor never prints for the file, so the build compiles no such function;
 * - a definition a header holds (doc/internals.md, "Prune"): PAL translates it only where the run's code calls it.
 *
 * Every annotation is read from that same text, where clang says it starts, so what exempts a function is what clang
 * parsed and the account compared. A file whose AST clang can't make is incomplete; a declaration it can't read or
 * place, or one whose earlier declaration the AST doesn't hold, is unread.
 */
async function palObligations(ledger, lines, run) {
    const show = (path) => shownPath(run.root, path);
    /** The SKIP lines printed for the definitions of headers, which each file of the run that includes them holds. */
    const shown = new Set();
    for (const { file, database, output, outputCwd, built } of run.read) {
        const source = runSource(run.root, run.index, file);
        const main = repositoryPath(run.root, file);
        let real;
        try {
            real = realPathAsStored(file, true);
        }
        catch {
            lines.push(ledger.incomplete(`AST        ${show(file)}  its real path can't be read, so which declarations clang places in it can't be told`));
            continue;
        }
        if (main === undefined) {
            lines.push(ledger.incomplete(`AST        ${show(file)}  isn't in the repository, so the functions it defines can't be keyed`));
            continue;
        }
        const text = Buffer.from(output, "utf8");
        const ast = palAst(run.command, database, run.cwd);
        const ran = await runCommand(ast.argv, ast.cwd, { ...process.env, LC_ALL: "C" }, text);
        if (ran.code !== 0) {
            lines.push(ledger.incomplete(`AST        ${show(file)}  clang's AST of it, which tells the functions it defines, can't be made: ${showCommand(ast.argv)} exits ${ran.code ?? "without starting"}: ${errorTail(ran)}`));
            continue;
        }
        const unread = (line) => lines.push(ledger.unread(`UNREAD     clang's AST of ${show(file)}: ${line}`));
        const before = lines.length;
        const declarations = ledger.records(readClangAst(ran.stdout), `clang's AST of ${show(file)}`, lines);
        let complete = lines.length === before;
        const byId = new Map(declarations.map(declaration => [declaration.id, declaration]));
        const places = outputPlaces(output);
        /** The annotations of `declaration`, each read from the text clang parsed where it says the annotation starts; undefined for each it can't read. */
        const annotations = (declaration) => declaration.annotations.map(annotation => {
            const read = annotation.spelled?.file === "<stdin>" ? annotationAt(text, annotation.spelled.offset) : undefined;
            return read === undefined ? undefined : { ...read, args: annotation.args };
        });
        const reals = new Map();
        const realOf = (path) => {
            if (!reals.has(path)) {
                try {
                    reals.set(path, realPathAsStored(path, true));
                }
                catch {
                    reals.set(path, undefined);
                }
            }
            return reals.get(path);
        };
        let asked = 0;
        for (const definition of declarations) {
            if (definition.body === undefined)
                continue;
            const { name } = definition;
            // clang's name for it, as a line shows it: the AST is the tool's text, so each control in it is written as \u{…}.
            const printedName = printedText(name);
            // Where the definition starts, by the line markers of the text clang parsed.
            const place = definition.start.file === "<stdin>" ? places[definition.start.line - 1] : undefined;
            const path = place === undefined || place.file.startsWith("<") ? undefined : resolve(outputCwd, place.file);
            const at = path === undefined ? undefined : realOf(path);
            if (place === undefined || path === undefined || at === undefined) {
                unread(`${printedName} starts at ${place === undefined ? `no line the preprocessor's markers place (${printedPath(definition.start.file)}:${definition.start.line})` : `${printedPath(place.file)}:${place.line}, a file whose real path can't be read`}, so whether it is in the file PAL translates can't be told`);
                complete = false;
                continue;
            }
            const where = `${show(path)}:${place.line}`;
            if (at !== real) {
                const line = `SKIP       ${where}  ${printedName}: a header's definition, which PAL proves only where the code it translates calls it`;
                if (repositoryPath(run.root, at) !== undefined && basename(at) !== "pal.h" && !shown.has(line))
                    lines.push(line);
                shown.add(line);
                continue;
            }
            // Every declaration of it, from the definition back to the first, each by the id its later one names.
            const chain = [definition];
            for (let previous = definition.previous; previous !== undefined && chain.length <= declarations.length; previous = chain.at(-1).previous) {
                const earlier = byId.get(previous);
                if (earlier === undefined)
                    break;
                chain.push(earlier);
            }
            if (chain.at(-1).previous !== undefined) {
                unread(`${printedName} at ${where}: its earlier declaration ${printedText(chain.at(-1).previous)} isn't a function declaration of the AST`);
                complete = false;
                continue;
            }
            const anchor = palAnchors.find(([prefix]) => name.startsWith(prefix));
            if (anchor !== undefined && definition.body.empty && definition.type === "void (void)" && !built.has(name)
                && annotations(definition).some(read => read?.name === anchor[1] && read.more && read.args === 2)) {
                lines.push(`SKIP       ${where}  ${printedName}: PAL's anchor for a pal.h Pulse block, which it reads as Pulse and the build's C never holds`);
                continue;
            }
            if (chain.every(declaration => annotations(declaration).some(read => read?.name === "pal-ignore" && !read.more && read.args === 0))) {
                lines.push(`SKIP       ${where}  ${printedName}: _pal_ignore on every declaration of it, so PAL leaves it out`);
                continue;
            }
            // A function is TU-local when any declaration of it says static, which the later ones inherit.
            const prefix = chain.some(declaration => declaration.static) ? run.prefixes?.get(file) : "";
            if (prefix === undefined) {
                lines.push(ledger.incomplete(`AST        ${where}  ${printedName}: the run's files can't all be read by their real paths, so the name PAL gives this static function can't be told`));
                complete = false;
                continue;
            }
            const unknown = ledger.obligation(source, "pal-function", functionKey(run.index, main, `${prefix}${name}`, place.line), `${where} ${printedName}`);
            if (unknown !== undefined)
                lines.push(unknown);
            asked++;
        }
        if (!asked && complete) {
            const unknown = ledger.nothingToCheck(source);
            if (unknown !== undefined)
                lines.push(unknown);
        }
    }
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
    const ledger = new TrustLedger();
    const fail = (line) => { lines.push(ledger.refusal(line)); };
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
        // Each C file of the run is a source the account must account for: by the functions it defines, or by its AST's word
        // that it defines none.
        for (const entry of run.files)
            ledger.source(runSource(root, index, resolve(root, entry)));
        const out = resolve(root, run.out);
        const diagnostics = (await readFile(join(out, "diagnostics.json"), "utf8").catch(() => undefined))?.trim();
        if (diagnostics !== "{}")
            fail(`PAL        ${show(out)}/diagnostics.json is ${diagnostics === undefined ? "missing" : `not {}: ${printedText(diagnostics.slice(0, 300))}`}`);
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
        /** Each implementation F* says it verified, discharging every verification condition: its own positive word. */
        const verified = new Set();
        for (const name of names) {
            const module = name.replace(/\.fsti?$/, "");
            const messages = await readFile(join(out, `${name}.messages`), "utf8").catch(() => undefined);
            if (messages === undefined) {
                fail(`F*         ${printedPath(name)}: F* wasn't run on it, or its messages weren't kept in ${printedPath(`${name}.messages`)}`);
                errored.add(module);
                continue;
            }
            const { messages: read_, errorsReported, verified: modules, discharged, unreadable } = readFStarMessages(messages);
            if (name.endsWith(".fst") && discharged && modules.includes(module))
                verified.add(module);
            for (const line of unreadable)
                fail(`F*         ${printedPath(name)}: a line F* printed that pdd-kit can't read: ${line.slice(0, 200)}`);
            // F*'s own count of the errors it reported is evidence of an error even when none of them is in the file.
            if (errorsReported > 0 && !read_.some(message => message.level === "Error")) {
                fail(`F*         ${printedPath(name)}: F* says it reported ${errorsReported} error(s), and none of them is in its messages`);
                errored.add(module);
            }
            for (const message of read_) {
                const at = `${printedPath(basename(message.file ?? name))}:${message.line}`;
                if (message.level === "Error") {
                    fail(`F*         ERROR ${message.number} ${at}: ${printedText(message.text.slice(0, 300))}`);
                    errored.add(basename(message.file ?? name).replace(/\.fsti?$/, ""));
                }
                else if (message.number === tacticAdmit)
                    fail(`ESCAPE     F* reports 296, a goal a tactic admitted, ${at}: ${printedText(message.text.slice(0, 300))}`);
                else if (message.number === escapeReport) {
                    // F* checks a module's dependencies with it when their checked files aren't there yet, so a target fact can be another generated module's.
                    const about = basename(message.file ?? "").replace(/\.fsti?$/, "");
                    const reported = /^Admitting a top-level assumption (\S+)\.Palow_(?:little_endian|ptr_64|max_align)$/.exec(message.text.trim());
                    const line = names.includes(`${about}.fst`) ? (await readFile(join(out, `${about}.fst`), "utf8")).replace(/\r\n/g, "\n").split("\n")[message.line - 1] : undefined;
                    if (reported?.[1] === about && line !== undefined && targetFact.test(line))
                        continue;
                    fail(`ESCAPE     F* reports 335, ${at}: ${printedText(message.text.slice(0, 300))}`);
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
                    fail(`ESCAPE     generated ${printedPath(file)}: a line end other than a line feed (a carriage return alone, or U+2028 or U+2029), which F* reads as a new line, so no line counts as one PAL wrote`);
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
                    fail(`ESCAPE     generated ${printedPath(file)}:${marker.line}: ${marker.marker}: ${printedText(marker.text)}  (an assume or admit is never trusted, whatever comment it has: prove it instead)`);
                }
            }
            const standard = palFiles.has(name) || palModule.exec(name)?.[1] === origin?.declName;
            if (!standard) {
                const source = await place(origin);
                sites.push(source === undefined
                    ? { label: `module ${printedText(module)}, Pulse an _include_pulse brings in that PAL places in no source this gate read`, anchors: [] }
                    : { label: `module ${printedText(module)}, raw Pulse an _include_pulse brings in`, source, anchors: [origin.start.line] });
                continue;
            }
            if (origin === undefined || module !== `Func_${origin.declName}`)
                continue;
            functions.push({
                run: index, module, origin, kind: assumed ?? "defined", contract: contractOf(origin.declName, text, fsti), clean: !escapes && !errored.has(module),
                proved: assumed === undefined && definesBody(text, origin.declName) && verified.has(module),
            });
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
                    ? { label: `_inline_pulse in ${printedText(declaration.name ?? declaration.text.split("\n")[0].slice(0, 60))}, which PAL places in no source this gate read`, anchors: [] }
                    : { label: `_inline_pulse in ${printedText(declaration.name)}, raw Pulse the proof takes as written`, source, anchors: [origin.start.line], through: origin.end.line });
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
                    fail(`PAL        ${show(file)}  PAL is given ${input}, whose \`..\` doesn't reach the same file as ${printedPath(file)}, so what PAL read can't be told: name the file without \`..\``);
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
        // What the run had to prove: each function its C files define, read from clang's AST of each file read whole, the
        // database command the gate checked for it and nothing read again.
        const whole = [];
        for (const reading of here) {
            const database = await databases.get(reading.file);
            whole.push({ file: reading.file, database: typeof database === "object" ? database : undefined, output: reading.output, outputCwd: reading.outputCwd, built: reading.built });
        }
        await palObligations(ledger, lines, { index, root, cwd, command, read: whole, prefixes: unitPrefixes(run.files.map(entry => resolve(root, entry))) });
        // What PAL proved of them: each function module it wrote with a body that F* verified with no error and no escape, by
        // the file and line PAL places it at. One PAL places in a header its preprocessor opened is the header's function,
        // which the run's code calls and no obligation names; one it places anywhere else proves what can't be told.
        const runFiles = new Set(run.files.map(entry => repositoryPath(root, resolve(root, entry))).filter((path) => path !== undefined));
        const headers = new Set();
        for (const reading of here) {
            for (const opened of reading.opened.pal) {
                try {
                    headers.add(realPathAsStored(opened, true));
                }
                catch {
                    // A header whose real path can't be read places no module.
                }
            }
        }
        for (const proved of functions.filter(entry => entry.run === index && entry.clean && entry.proved)) {
            const { origin } = proved;
            const path = origin.file === undefined ? undefined : repositoryPath(root, origin.file);
            if (path !== undefined && runFiles.has(path)) {
                ledger.evidence("pal-function", functionKey(index, path, origin.declName, origin.start.line), proved.module);
                continue;
            }
            let header = false;
            try {
                header = origin.file !== undefined && headers.has(realPathAsStored(origin.file, true));
            }
            catch {
                header = false;
            }
            if (!header)
                lines.push(ledger.unread(`UNREAD     ${proved.module}: PAL places it in ${origin.file === undefined ? "no file" : show(origin.file)}, neither a C file of its run nor a header its preprocessor opened, so what it proves can't be told`));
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
        const proved = functions.find(other => other.clean && other.proved && other.origin.declName === name && other.contract !== undefined && contract !== undefined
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
    for (const line of trust.lines)
        lines.push(/^(?:MISSING|STRAY) /.test(line) ? ledger.refusal(line) : line);
    const verdict = ledger.verdict();
    lines.push(...verdict.lines);
    return { text: lines.join("\n"), ok: verdict.justified };
}
return { palIrFile, irDeclarations, palTrust };
})();

// readers/palcs-ranges-rules.ts
const module_readers_palcs_ranges_rules = (() => {
/**
 * The decisions readers/palcs-ranges.ts makes while it reads palcs's `source_range_info.json`, on plain values, proved
 * with LemmaScript: whether an entry places a construct, and which entries become records and which are unread, every
 * entry one or the other, in their order. JSON.parse, the shape checks of an entry and of each position, and the words
 * of each unread line stay in palcs-ranges.ts.
 */
/** Whether `line` and `character` are a position palcs writes: both 0-based, so neither is below 0. */
//@ pure
function positionRead(line, character) {
    return line >= 0 && character >= 0;
}
/** Whether an entry places a construct: it is in palcs's shape, and its range starts and ends at positions palcs writes. */
//@ pure
function entryRead(entry) {
    // Note: the call is the function itself, which readRecords and unreadEntries rely on.
    //@ ensures \result === entryRead(entry)
    return entry.shaped && positionRead(entry.startLine, entry.startCharacter) && positionRead(entry.endLine, entry.endCharacter);
}
/** How many of the first `n` entries place a construct. */
//@ pure
function readBefore(entries, n) {
    //@ type n nat
    //@ type \result nat
    //@ decreases n
    if (n < 1 || n > entries.length)
        return 0;
    return readBefore(entries, n - 1) + (entryRead(entries[n - 1]) ? 1 : 0);
}
/**
 * The constructs the entries place, in the entries' order: each entry that places one, as its module, its construct,
 * its C# file and where its range starts.
 */
function readRecords(entries) {
    //@ type i nat
    // Every entry that places a construct is a record, in order, as its module, construct, file and the start of its range, and nothing else is
    //@ ensures \result.length === readBefore(entries, entries.length)
    //@ ensures forall(k: nat, k < entries.length && entryRead(entries[k]) ==> readBefore(entries, k) < \result.length)
    //@ ensures forall(k: nat, forall(j: nat, k < entries.length && entryRead(entries[k]) && j === readBefore(entries, k) && j < \result.length ==> \result[j].module === entries[k].module && \result[j].construct === entries[k].construct && \result[j].file === entries[k].file))
    //@ ensures forall(k: nat, forall(j: nat, k < entries.length && entryRead(entries[k]) && j === readBefore(entries, k) && j < \result.length ==> \result[j].line === entries[k].startLine && \result[j].character === entries[k].startCharacter))
    const records = [];
    let i = 0;
    while (i < entries.length) {
        //@ invariant i <= entries.length
        //@ invariant records.length === readBefore(entries, i)
        //@ invariant forall(k: nat, k < i && entryRead(entries[k]) ==> readBefore(entries, k) < records.length)
        //@ invariant forall(k: nat, forall(j: nat, k < i && entryRead(entries[k]) && j === readBefore(entries, k) && j < records.length ==> records[j].module === entries[k].module && records[j].construct === entries[k].construct && records[j].file === entries[k].file))
        //@ invariant forall(k: nat, forall(j: nat, k < i && entryRead(entries[k]) && j === readBefore(entries, k) && j < records.length ==> records[j].line === entries[k].startLine && records[j].character === entries[k].startCharacter))
        //@ decreases entries.length - i
        const entry = entries[i];
        if (entryRead(entry))
            records.push({ module: entry.module, construct: entry.construct, file: entry.file, line: entry.startLine, character: entry.startCharacter });
        i = i + 1;
    }
    return records;
}
/** The entries that place no construct, by their index in the array, in order. */
function unreadEntries(entries) {
    //@ type i nat
    // Every entry that places no construct is unread, by its index, in order, and nothing else is, so with the records every entry is told
    //@ ensures \result.length + readBefore(entries, entries.length) === entries.length
    //@ ensures forall(k: nat, k < entries.length && !entryRead(entries[k]) ==> readBefore(entries, k) <= k && k < \result.length + readBefore(entries, k))
    //@ ensures forall(k: nat, forall(j: nat, k < entries.length && !entryRead(entries[k]) && j + readBefore(entries, k) === k && j < \result.length ==> \result[j] === k))
    const unread = [];
    let i = 0;
    while (i < entries.length) {
        //@ invariant i <= entries.length
        //@ invariant unread.length + readBefore(entries, i) === i
        //@ invariant forall(k: nat, k < i && !entryRead(entries[k]) ==> readBefore(entries, k) <= k && k < unread.length + readBefore(entries, k))
        //@ invariant forall(k: nat, forall(j: nat, k < i && !entryRead(entries[k]) && j + readBefore(entries, k) === k && j < unread.length ==> unread[j] === k))
        //@ decreases entries.length - i
        if (!entryRead(entries[i]))
            unread.push(i);
        i = i + 1;
    }
    return unread;
}
// The spot functions sit here, beside the helpers the contracts name: lsc writes an imported function's contract into the
// tests module without those helpers, so a spot there couldn't build. palcs-ranges-rules.test.ts runs them in Node, and
// its refuted spots claim a wrong answer from a spot's proved contract.
/** Three entries as palcs's shape checks see them, each starting at line 5, character 4: one in palcs's shape, one not, and one whose range ends before line 0. */
//@ pure
function sampleEntries() {
    // Note: the call is the function itself, which the spot functions rely on.
    //@ ensures \result === sampleEntries()
    const line = 5;
    const character = 4;
    return [
        { shaped: true, module: "M", construct: "Pay", file: "Pay.cs", startLine: line, startCharacter: character, endLine: 9, endCharacter: 1 },
        { shaped: false, module: "", construct: "", file: "", startLine: line, startCharacter: character, endLine: line, endCharacter: character },
        { shaped: true, module: "M", construct: "Fee", file: "Fee.cs", startLine: line, startCharacter: character, endLine: -1, endCharacter: character },
    ];
}
// pdd_spot: an entry in palcs's shape at positions palcs writes is a record, at its range's start.
//@ ensures \result === 5
function spotRecordStart() {
    const entries = sampleEntries();
    const records = readRecords(entries);
    if (records.length !== 1)
        return entries.length;
    return records[0].line;
}
// pdd_spot: a record starts at its range's start character.
//@ ensures \result === 4
function spotRecordCharacter() {
    const entries = sampleEntries();
    const records = readRecords(entries);
    if (records.length !== 1)
        return entries.length;
    return records[0].character;
}
// pdd_spot: a record names the construct its entry names.
//@ ensures \result === "Pay"
function spotRecordConstruct() {
    const records = readRecords(sampleEntries());
    if (records.length !== 1)
        return "";
    return records[0].construct;
}
// pdd_spot: an entry not in palcs's shape is unread, by its index.
//@ ensures \result === 1
function spotUnshapedUnread() {
    const entries = sampleEntries();
    const unread = unreadEntries(entries);
    if (unread.length !== 2)
        return entries.length;
    return unread[0];
}
// pdd_spot: an entry whose range ends before line 0 is unread, though it is in palcs's shape.
//@ ensures \result === 2
function spotNegativeEndUnread() {
    const entries = sampleEntries();
    const unread = unreadEntries(entries);
    if (unread.length !== 2)
        return entries.length;
    return unread[1];
}
// pdd_spot: a position at line 0 and character 0 is one palcs writes.
//@ ensures \result === true
function spotOriginRead() {
    const origin = 0;
    return positionRead(origin, origin);
}
// pdd_spot: a position at character -1 is not.
//@ ensures \result === false
function spotNegativeCharacter() {
    const negative = -1;
    return positionRead(0, negative);
}
// pdd_spot: no entries are neither records nor unread.
//@ ensures \result === 0
function spotEmpty() {
    const records = readRecords([]);
    const unread = unreadEntries([]);
    return records.length + unread.length;
}
return { positionRead, entryRead, readBefore, readRecords, unreadEntries, sampleEntries, spotRecordStart, spotRecordCharacter, spotRecordConstruct, spotUnshapedUnread, spotNegativeEndUnread, spotOriginRead, spotNegativeCharacter, spotEmpty };
})();

// readers/palcs-ranges.ts
const module_readers_palcs_ranges = (() => {
const { printedText } = module_workflows_lib_printed_path;
/**
 * The reader of palcs's `source_range_info.json` (pal-csharp's R2.2): for each construct palcs emitted, the module it is
 * in, its name, and the C# span it came from. The shape is palcs's own, at the pinned pal-csharp (Pal.Tool's
 * `Provenance`): an array of `{ module, file, construct, source: { file, range: { start, end } } }`, each position a
 * 0-based `{ line, character }`. Every entry not in that shape is unread, so a caller refuses rather than take a construct
 * it can't place for one palcs never emitted. Which entries are records and which are unread, every entry one or the
 * other, in order, is decided in palcs-ranges-rules.ts, proved with LemmaScript.
 */
const { readRecords, unreadEntries } = module_readers_palcs_ranges_rules;
const isObject = (value) => typeof value === "object" && value !== null && !Array.isArray(value);
const hasExactly = (value, keys) => Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));
/** Whether `value` is a position in palcs's shape: exactly a line and a character, both safe integers. Whether they are 0 or more, palcs-ranges-rules.ts decides. */
const isPosition = (value) => isObject(value) && hasExactly(value, ["line", "character"]) && Number.isSafeInteger(value.line) && Number.isSafeInteger(value.character);
/** An entry not in palcs's shape, as palcs-ranges-rules.ts takes one. */
const unshaped = { shaped: false, module: "", construct: "", file: "", startLine: 0, startCharacter: 0, endLine: 0, endCharacter: 0 };
/** One entry of the array as palcs-ranges-rules.ts reads it: whether it is in palcs's shape, and its fields when it is. */
function entryOf(entry) {
    if (!isObject(entry) || !hasExactly(entry, ["module", "file", "construct", "source"]))
        return unshaped;
    const { module, file, construct, source } = entry;
    if (typeof module !== "string" || typeof file !== "string" || typeof construct !== "string" || !isObject(source) || !hasExactly(source, ["file", "range"]))
        return unshaped;
    const { range } = source;
    if (typeof source.file !== "string" || !isObject(range) || !hasExactly(range, ["start", "end"]) || !isPosition(range.start) || !isPosition(range.end))
        return unshaped;
    return { shaped: true, module, construct, file: source.file, startLine: range.start.line, startCharacter: range.start.character, endLine: range.end.line, endCharacter: range.end.character };
}
/** What `source_range_info.json` holds, read whole: each construct, and each entry, or the whole text, it can't read. */
function readSourceRanges(text) {
    let value;
    try {
        value = JSON.parse(text);
    }
    catch (error) {
        return { records: [], unread: [`source_range_info.json isn't JSON: ${printedText(error instanceof Error ? error.message : String(error))}`] };
    }
    if (!Array.isArray(value))
        return { records: [], unread: ["source_range_info.json isn't a list of constructs"] };
    const listed = value;
    const entries = listed.map(entryOf);
    const unread = unreadEntries(entries).map(at => `source_range_info.json's entry ${at} isn't a construct and its C# span: ${printedText(String(JSON.stringify(listed[at])).slice(0, 200))}`);
    return { records: readRecords(entries), unread };
}
return { readSourceRanges };
})();

// readers/dotnet-sdk-lines.ts
const module_readers_dotnet_sdk_lines = (() => {
/**
 * The reading of what `dotnet --list-sdks` prints, as plain functions of text with no regular expression, no split and no
 * trim, so each is proved as written: the listing's lines, each trimmed as JavaScript's trim does and the empty ones
 * left out, and of each line the SDK's version when it is `<version> [<folder>]`. readers/dotnet-sdks.ts reads every
 * listing through them. Lean counts a text in Unicode scalars and Node in UTF-16 code units; the lines and versions come
 * out the same either way, since every character the rules look at (a line feed, JavaScript's white space and line ends,
 * a space, `[` and `]`) is one code unit, and nothing is compared by case.
 */
/**
 * Whether `c` is one of the characters JavaScript's trim takes off a text's ends, which are also the ones its regular
 * expressions read as white space (`\s`): its white space and line ends.
 */
function isTrimSpace(c) {
    // Note: a call is the rule itself, this one expression, which a test compares with JavaScript's trim and \s on every code unit.
    //@ ensures \result === isTrimSpace(c)
    return c === "\t" || c === "\n" || c === "\u000b" || c === "\u000c" || c === "\r" || c === " " || c === "\u00a0" || c === "\u1680" || (c.length === 1 && c >= "\u2000" && c <= "\u200a") || c === "\u2028" || c === "\u2029" || c === "\u202f" || c === "\u205f" || c === "\u3000" || c === "\ufeff";
}
/** Whether `c` ends a line for JavaScript's regular expressions, so that `.` doesn't match it. */
function isLineEnd(c) {
    // Note: a call is the rule itself, this one expression, which a test compares with what `.` matches on every code unit.
    //@ ensures \result === isLineEnd(c)
    return c === "\n" || c === "\r" || c === "\u2028" || c === "\u2029";
}
/** Where `text`'s first character from `start` on that isn't a trim space is, or `text`'s length when there is none. */
//@ pure
function firstKept(text, start) {
    //@ type start nat
    //@ type \result nat
    //@ ensures \result >= 0
    //@ decreases text.length - start
    if (start < text.length && isTrimSpace(text.slice(start, start + 1)))
        return firstKept(text, start + 1);
    return start;
}
/** Where `text`'s last character before `end` that isn't a trim space ends, going no lower than `start`. */
//@ pure
function lastKept(text, start, end) {
    //@ type start nat
    //@ type end nat
    //@ type \result nat
    //@ ensures \result >= 0
    //@ decreases end
    if (end > 0 && end > start && isTrimSpace(text.slice(end - 1, end)))
        return lastKept(text, start, end - 1);
    return end;
}
/** `text` with the trim spaces taken off both ends, as JavaScript's trim does: the reader `trimmed` is held to. */
//@ pure
function trimSpec(text) {
    const start = firstKept(text, 0);
    const stop = lastKept(text, start, text.length);
    return text.slice(start, stop);
}
/** `text` with the trim spaces taken off both ends, as JavaScript's trim does. */
function trimmed(text) {
    // Any text loses exactly the white space and line ends JavaScript's trim takes off its two ends, and keeps everything between.
    //@ type start nat
    //@ type end nat
    //@ ensures \result === trimSpec(text)
    let start = 0;
    while (start < text.length) {
        //@ invariant start <= text.length
        //@ invariant firstKept(text, start) === firstKept(text, 0)
        //@ done_with firstKept(text, 0) === start
        //@ decreases text.length - start
        if (isTrimSpace(text.slice(start, start + 1)) === false)
            break;
        start = start + 1;
    }
    let end = text.length;
    while (end > start) {
        //@ invariant start === firstKept(text, 0) && start <= end && end <= text.length
        //@ invariant lastKept(text, start, end) === lastKept(text, start, text.length)
        //@ done_with lastKept(text, start, text.length) === end
        //@ decreases end
        if (isTrimSpace(text.slice(end - 1, end)) === false)
            break;
        end = end - 1;
    }
    return text.slice(start, end);
}
/** Where `line`'s first trim space from `start` on is, or `line`'s length when there is none. */
//@ pure
function firstSpace(line, start) {
    //@ type start nat
    //@ type \result nat
    //@ decreases line.length - start
    if (start < line.length && !isTrimSpace(line.slice(start, start + 1)))
        return firstSpace(line, start + 1);
    return start;
}
/** Whether no character of `line` from `start` up to `end` ends a line. */
//@ pure
function noLineEnd(line, start, end) {
    //@ type start nat
    //@ type end nat
    //@ decreases end - start
    if (start >= end)
        return true;
    if (isLineEnd(line.slice(start, start + 1)))
        return false;
    return noLineEnd(line, start + 1, end);
}
/**
 * The version a line names when it is `<version> [<folder>]`, as `/^(\S+) \[.+\]$/` reads it: the line up to its first
 * white space, which must be a space, then `[`, at least one character that isn't a line end, and `]` at the line's end.
 * Any other line names none, "". The reader `sdkVersion` is held to this.
 */
//@ pure
function sdkVersionSpec(line) {
    const w = firstSpace(line, 0);
    if (w > 0 && w + 3 < line.length && line.slice(w, w + 2) === " [" && line.slice(line.length - 1, line.length) === "]" && noLineEnd(line, w + 2, line.length - 1))
        return line.slice(0, w);
    return "";
}
/** The version a line of `dotnet --list-sdks` names as `<version> [<folder>]`, or "" when the line isn't one. */
function sdkVersion(line) {
    // Any line names a version exactly when it is a run of non-white-space characters, a space, [, at least one character that ends no line, and ], and the version is that run.
    //@ type w nat
    //@ type p nat
    //@ type last nat
    //@ ensures \result === sdkVersionSpec(line)
    let w = 0;
    while (w < line.length) {
        //@ invariant w <= line.length
        //@ invariant firstSpace(line, w) === firstSpace(line, 0)
        //@ done_with firstSpace(line, 0) === w
        //@ decreases line.length - w
        if (isTrimSpace(line.slice(w, w + 1)))
            break;
        w = w + 1;
    }
    if (!(w > 0 && w + 3 < line.length && line.slice(w, w + 2) === " [" && line.slice(line.length - 1, line.length) === "]"))
        return "";
    // Where the folder's last character ends: the line's `]`.
    const last = line.length - 1;
    let ok = true;
    let p = w + 2;
    while (p < last) {
        //@ invariant p <= last
        //@ invariant (ok && noLineEnd(line, p, last)) === noLineEnd(line, w + 2, last)
        //@ decreases last - p
        if (isLineEnd(line.slice(p, p + 1)))
            ok = false;
        p = p + 1;
    }
    return ok ? line.slice(0, w) : "";
}
/** `listing` with `line` read after its lines: trimmed, left out when that leaves nothing, else its version or the line itself unread. */
//@ pure
function withLine(listing, line) {
    if (trimSpec(line) === "")
        return listing;
    if (sdkVersionSpec(trimSpec(line)) !== "")
        return { records: [...listing.records, sdkVersionSpec(trimSpec(line))], unread: listing.unread };
    return { records: listing.records, unread: [...listing.unread, trimSpec(line)] };
}
/**
 * The reading of `text` from its character `i` on, with `line` read since the last line feed and `listing` the lines
 * before it: a line feed ends a line, and the text's end ends the last one. The reader `readSdkLines` is held to this.
 */
//@ pure
function sdkListingFrom(text, i, line, listing) {
    //@ type i nat
    //@ decreases text.length - i
    if (i >= text.length)
        return withLine(listing, line);
    const c = text.slice(i, i + 1);
    if (c === "\n")
        return sdkListingFrom(text, i + 1, "", withLine(listing, line));
    return sdkListingFrom(text, i + 1, line + c, listing);
}
/**
 * The SDKs `dotnet --list-sdks` lists, one a line as `<version> [<folder>]`, by version; and each other line that holds
 * anything, trimmed, so a listing that can't be read is told from one that lists no SDK.
 */
function readSdkLines(text) {
    // Any listing reads, line by line in order, as the version of each line that is a version and a bracketed folder, and every other line that isn't blank, unread.
    //@ type i nat
    //@ ensures \result === sdkListingFrom(text, 0, "", { records: [], unread: [] })
    //@ ensures forall(k: nat, k < \result.records.length ==> \result.records[k] !== "")
    const records = [];
    const unread = [];
    let line = "";
    let i = 0;
    while (i < text.length) {
        //@ invariant i <= text.length
        //@ invariant sdkListingFrom(text, i, line, { records: records, unread: unread }) === sdkListingFrom(text, 0, "", { records: [], unread: [] })
        //@ invariant forall(k: nat, k < records.length ==> records[k] !== "")
        //@ decreases text.length - i
        const c = text.slice(i, i + 1);
        if (c === "\n") {
            const kept = trimmed(line);
            if (kept !== "") {
                const version = sdkVersion(kept);
                if (version !== "")
                    records.push(version);
                else
                    unread.push(kept);
            }
            line = "";
        }
        else
            line = line + c;
        i = i + 1;
    }
    const lastLine = trimmed(line);
    if (lastLine !== "") {
        const lastVersion = sdkVersion(lastLine);
        if (lastVersion !== "")
            records.push(lastVersion);
        else
            unread.push(lastLine);
    }
    return { records, unread };
}
// The spot functions: exact answers, each proved from the contracts above alone, and each run by dotnet-sdk-lines.test.ts.
// They sit here, beside the readers their contracts name.
// pdd_spot: a line `<version> [<folder>]` names its SDK by version.
//@ ensures \result === { records: ["8.0.100"], unread: [] }
function spotOneSdk() {
    return readSdkLines("8.0.100 [/usr/share/dotnet/sdk]\n");
}
// pdd_spot: Windows line ends and the spaces around a line are no part of it.
//@ ensures \result === { records: ["8.0.100", "10.0.100"], unread: [] }
function spotWindowsLines() {
    return readSdkLines("  8.0.100 [C:\\Program Files\\dotnet\\sdk]\r\n10.0.100 [C:\\x]  \r\n");
}
// pdd_spot: a line that isn't a version and a folder is unread, as trimmed, never read as an SDK.
//@ ensures \result === { records: [], unread: ["Welcome to .NET!"] }
function spotNotAnSdk() {
    return readSdkLines(" Welcome to .NET! \n");
}
// pdd_spot: blank lines are neither SDKs nor unread.
//@ ensures \result === { records: [], unread: [] }
function spotBlankLines() {
    return readSdkLines("\n \t\n\n");
}
// pdd_spot: the white space after the version must be a space.
//@ ensures \result === ""
function spotTabBeforeFolder() {
    return sdkVersion("8.0.100\t[x]");
}
// pdd_spot: the folder holds at least one character.
//@ ensures \result === ""
function spotEmptyFolder() {
    return sdkVersion("8.0.100 []");
}
// pdd_spot: the folder may hold spaces and brackets, as long as the line ends with `]`.
//@ ensures \result === "8.0.100"
function spotSpacedFolder() {
    return sdkVersion("8.0.100 [/a b/[c]]");
}
return { isTrimSpace, isLineEnd, firstKept, lastKept, trimSpec, trimmed, firstSpace, noLineEnd, sdkVersionSpec, sdkVersion, withLine, sdkListingFrom, readSdkLines, spotOneSdk, spotWindowsLines, spotNotAnSdk, spotBlankLines, spotTabBeforeFolder, spotEmptyFolder, spotSpacedFolder };
})();

// readers/dotnet-sdks.ts
const module_readers_dotnet_sdks = (() => {
const { printedText } = module_workflows_lib_printed_path;
const { readSdkLines } = module_readers_dotnet_sdk_lines;
/**
 * The SDKs `dotnet --list-sdks` lists, one a line as `<version> [<folder>]`, by version; and each other line that holds
 * anything, so a listing that can't be read is told from one that lists no SDK. The lines are read by dotnet-sdk-lines.ts's
 * proved reader; the words of each unread line are this file's.
 */
function readDotnetSdks(listing) {
    const read = readSdkLines(listing);
    return { records: read.records, unread: read.unread.map(line => `"${printedText(line)}" isn't an SDK's version and folder`) };
}
return { readDotnetSdks };
})();

// backends/pulse-csharp/setup.ts
const module_backends_pulse_csharp_setup = (() => {
const { sh } = module_shell_lines;
const { absolutePathLines } = module_backends_path_program;
const { posixSh } = module_backends_sh;
const { buildGuardLine, platformsText, systemLine, systemProgramLine } = module_backends_system;
/** pal-csharp at the commit the design pins; it has no tags. */
const palcsPin = { tool: "pal-csharp", version: "b569258c78f65366a5591f75f82b558d6f3f52db", source: "https://github.com/FStarLang/pal-csharp" };
/**
 * The F* pal-csharp builds from source by its own `tools/fstar-source.txt`: F* PR #4798 (native Pulse exceptions) at
 * `head`, with master's `merged` merged in by tools/install-fstar.sh under a fixed identity and date, the merge it
 * checks being `commit`, and Z3 5.3.0. `fstar.exe --version` names no nightly for it, which records the commit it built
 * in tools/fstar/version.txt. `z3Builds` is the Z3 5.3.0 build for each platform, as system.ts names it, that F*'s
 * `.scripts/get_fstar_z3.sh` at `head` downloads for that build, as pal-csharp's `make tools` runs it, with no `--kernel`
 * or `--arch`: the release asset's `url` and its `sha256`, as the release lists it, and the SHA-256 of the `bin/z3` in it
 * (`z3`). `z3Downloads` are the other files that script downloads in make tools there: the Z3s F*'s own build runs with
 * (4.8.5, 4.13.3 and 4.15.3, the x64 4.8.5 on ARM64 too) and Z3 5.3.0's license, beside its Linux x64 wheel. The script
 * checks none of them, so palcsInstall runs make tools with a curl that keeps each only when its SHA-256 is the pinned
 * one, and checks the `bin/z3` make tools leaves in tools/fstar/lib/fstar.
 * There is none for a Linux whose C library is musl (its Linux builds need glibc), and none for Windows: the script
 * reads `uname -s` as Windows only under Cygwin, never under Git for Windows' sh, which pdd-kit runs, and has no ARM64
 * Windows build. So pal-csharp can't be installed there.
 */
const palcsFStar = {
    version: "pal-csharp's source build of F* PR #4798",
    commit: "b6b10e72d9cd42a56e5b09c25208de61119bf484",
    head: "dae442be92f59010232789ec9d4eb4ce6fce6a5e",
    merged: "b09d608ca5a580ceebbb3ffae3d8cad4bbbfaf69",
    z3: "5.3.0",
    z3Builds: {
        "linux-x64": {
            url: "https://github.com/Z3Prover/z3/releases/download/z3-5.3.0/z3_solver-5.3.0.0-py3-none-manylinux_2_27_x86_64.whl",
            sha256: "b69e5ae0d82ecfc93cfdf19c4096daff479a1c59476590418d115b7f80d73a45",
            z3: "4da6a0f78424098b600a9112ebb9d8ce45de248a4913c26dd7d472e6dabef6d3",
        },
        "linux-arm64": {
            url: "https://github.com/Z3Prover/z3/releases/download/z3-5.3.0/z3-5.3.0-arm64-glibc-2.38.zip",
            sha256: "3a00e85d1ba7499e76050e99df9a8e368c790d39a9eb6367a392d68ce704aa7f",
            z3: "62cc90fbb1ce0d6310009a6feecf29ff719498950dbe5396ccff750130f1adcc",
        },
        "darwin-x64": {
            url: "https://github.com/Z3Prover/z3/releases/download/z3-5.3.0/z3-5.3.0-x64-osx-13.3.zip",
            sha256: "9c897e5aaef0fe0751fa692feb695ebde15aa5641ec7871ca2995e067f5bbd1a",
            z3: "ea476914a327d6efd95df296a71ac5c4cb227e35d18523d6686c92c8f2587b8f",
        },
        "darwin-arm64": {
            url: "https://github.com/Z3Prover/z3/releases/download/z3-5.3.0/z3-5.3.0-arm64-osx-13.3.zip",
            sha256: "ef56978326261537a3aaaceb788d2422d4c34daa4091cdb15af38abff56abfcb",
            z3: "001ead70f37fe61180213352b1887bab7ff3ac642a36082063d08827d1d80e0c",
        },
    },
    z3Downloads: [
        { url: "https://github.com/Z3Prover/z3/releases/download/Z3-4.8.5/z3-4.8.5-x64-ubuntu-16.04.zip", sha256: "53ec8466bc33cbf099b3322ca46770e9fa742e81f0e8433a720746ac0f617c7d" },
        { url: "https://github.com/Z3Prover/z3/releases/download/Z3-4.8.5/z3-4.8.5-x64-osx-10.14.2.zip", sha256: "c99b9d128f40efa8de1e1068aca11c097823715c099439de0d1b91f53ff18c77" },
        { url: "https://github.com/Z3Prover/z3/releases/download/z3-4.13.3/z3-4.13.3-x64-glibc-2.35.zip", sha256: "32c7377026733c9d7b33c21cd77a68f50ba682367207b031a6bfd80140a8722f" },
        { url: "https://github.com/Z3Prover/z3/releases/download/z3-4.13.3/z3-4.13.3-arm64-glibc-2.34.zip", sha256: "5bc5fd2c501445970de3b13d5699ff601ff51d3e496cb15ce67d7ee2a4a93b03" },
        { url: "https://github.com/Z3Prover/z3/releases/download/z3-4.13.3/z3-4.13.3-x64-osx-13.7.zip", sha256: "8d4103854c0b7a59a27ae206d5d0f0fca48b65dbbe4fd1c13eed396d75da092f" },
        { url: "https://github.com/Z3Prover/z3/releases/download/z3-4.13.3/z3-4.13.3-arm64-osx-13.7.zip", sha256: "2b2c6e23ff5488722bc93002e04c6d6f60d621af9d345f2e05a8691b40280e53" },
        { url: "https://github.com/Z3Prover/z3/releases/download/z3-4.15.3/z3-4.15.3-x64-glibc-2.39.zip", sha256: "94549c5e31a75b9c543fe6eea8f32927054765c2e92e696d2d6dde0eedf348a1" },
        { url: "https://github.com/Z3Prover/z3/releases/download/z3-4.15.3/z3-4.15.3-arm64-glibc-2.34.zip", sha256: "78b383374905a20af7f38cb3e8e9e8e38c5cb3d23a8c2fbf8f54ff4b41a9c605" },
        { url: "https://github.com/Z3Prover/z3/releases/download/z3-4.15.3/z3-4.15.3-x64-osx-13.7.6.zip", sha256: "82df675b8b7c4af2e7d8ef94056fcd6fb626198e2855d976134c878f243c96a0" },
        { url: "https://github.com/Z3Prover/z3/releases/download/z3-4.15.3/z3-4.15.3-arm64-osx-13.7.6.zip", sha256: "941659417b5464a361c49089658509f3118a0c3e8d4f8a1dc999f8b5cd1f3c71" },
        { url: "https://raw.githubusercontent.com/Z3Prover/z3/z3-5.3.0/LICENSE.txt", sha256: "e617cad2ab9347e3129c2b171e87909332174e17961c5c3412d0799469111337" },
    ],
};
/**
 * What pdd-kit's own build of {@link palcsFStar} starts from: opam's release binary for each platform it builds on, with
 * the SHA-256 pdd-kit took of it (the release lists none), the opam-repository commit every package resolves from, and
 * the OCaml F* is compiled with, the one F*'s own builds use.
 */
const palcsFStarBuild = {
    opam: {
        version: "2.3.0",
        sha256: {
            "linux-x64": "324e78e3f33efeba279aacf9f9610cfec7b2df7d7e0e1640f75f09de85f96cc9",
            "linux-arm64": "c363d070b1771b6830c6806eb9fd5ff1a54d0fe97bf389cd2dff20b6d203b2ad",
            "darwin-arm64": "b35efa25668996f8df807b57b571aaccb5a6f78395cbefd32a3860df6d3eef39",
            "darwin-x64": "9cf6031b599c862f0a0886f2b0354bb80cd8cad21a349c7894e55fac54209c83",
            "win32-x64": "925e7059ae6e5aefae729dd8ea66cd92b21450b50d8e6564d185443e41c1cd84",
        },
    },
    opamRepository: { url: "https://github.com/ocaml/opam-repository.git", commit: "2c0f4dd84bac53aa1843680ea8b083b78acdb0fc" },
    ocaml: "5.3.0",
};
/**
 * The .NET runtime palcs runs on in pdd-kit's own tool set: Microsoft.NETCore.App 10.0.16 from Microsoft's archive for each
 * platform. `sha512` is the digest the release's releases.json lists
 * (https://builds.dotnet.microsoft.com/dotnet/release-metadata/10.0/releases.json), and `sha256` is the same file's.
 */
const dotnetRuntimePin = {
    tool: "dotnet-runtime",
    version: "10.0.16",
    source: "https://builds.dotnet.microsoft.com/dotnet/release-metadata/10.0/releases.json",
    archives: {
        "linux-x64": { url: "https://builds.dotnet.microsoft.com/dotnet/Runtime/10.0.16/dotnet-runtime-10.0.16-linux-x64.tar.gz", sha256: "44eba45968ab7c657bb4eed34de8833c0e682703ab86d0748bb837f0e349f123", sha512: "b4cd850a1a2e35254220372ee825feca202df3f51d869c14e7b98ea348ee125c3bbc4f6fa41270f73041d3a167cac2010f148aa2e3070c7791eeb75ad706265d" },
        "linux-arm64": { url: "https://builds.dotnet.microsoft.com/dotnet/Runtime/10.0.16/dotnet-runtime-10.0.16-linux-arm64.tar.gz", sha256: "219cce608c7d8d1c80190c6417a7ebb92cd8889fab6c709bab765707fc8c580a", sha512: "b49e0acb2ec8c0c0d47b10d7aaef4d400f3bf621823bf3522e589fa3ffe2afd2728a1b8405ef5bc2df6ff5d04ec77389878bc0c0e351d2fe07bfac6e1b8895c7" },
        "darwin-arm64": { url: "https://builds.dotnet.microsoft.com/dotnet/Runtime/10.0.16/dotnet-runtime-10.0.16-osx-arm64.tar.gz", sha256: "fa832935df78a4fc7888645bc7adf7fa6ec402acb94b3b032e32d74904409b52", sha512: "33373e33c543962c02936761c1f5f0fa766896b503f878bc4b6bcb153175f1595e2788c40a9c8592bfc338cfc13080189668cc9b97dba396d8370dee1ba727f7" },
        "darwin-x64": { url: "https://builds.dotnet.microsoft.com/dotnet/Runtime/10.0.16/dotnet-runtime-10.0.16-osx-x64.tar.gz", sha256: "d8ff8ec4cf6d5b55f30a144e24b6127a0fcf14ba1a0f88eeee29a6c1fe1288d2", sha512: "d0ee2807121728e01e0520f8e87c6cec3f0b450c86e6ceb41e52b73df2a02cf5f13d9845f7c2df0085ae93346710c4de12c91ddafe079d336f5ce78b9a2fa5cb" },
        "win32-x64": { url: "https://builds.dotnet.microsoft.com/dotnet/Runtime/10.0.16/dotnet-runtime-10.0.16-win-x64.zip", sha256: "d1259eddbd6dcbceee3ec848373bbd22dffc49961807fea1912e2da29ce61e74", sha512: "49d59abed15d08c1369a9b8b4441dc472ef95a915d38c0c1090d0b2d6b5fa9e430cf4e6a410629afeab54dac4b3b0d102ebcdc07ae3930f5954dcf8fe0c30858" },
        "win32-arm64": { url: "https://builds.dotnet.microsoft.com/dotnet/Runtime/10.0.16/dotnet-runtime-10.0.16-win-arm64.zip", sha256: "ffb9ec249a03cbbc6dcd3218b1815c597c19a279ee18211a27e6cf99d199b3e1", sha512: "e72917884cf40bc236d201797916dda0d0f40a1f753163affaecd9b022f115f27bf37fa1e2d44a294370ff27c4233c1c8ef669c5ccf1ef781ef5b498cbf04caf" },
    },
};
/**
 * The .NET SDK pdd-kit's own .NET projects build with (palcs, the trust account's TrustMarkers program, the il tool's stock
 * build, and the tool set's palcs), pinned in each one's global.json with no roll-forward. A user's own project builds
 * with whatever SDK its own global.json selects.
 */
const palcsSdkPin = {
    tool: "dotnet-sdk",
    version: "10.0.405",
    source: "https://builds.dotnet.microsoft.com/dotnet/release-metadata/10.0/releases.json",
    // Microsoft's archive of the SDK for each platform pal-csharp installs on (see palcsGuard): `sha512` is the digest
    // releases.json lists for it, and `sha256` is the same file's, which dotnetInstall checks before it unpacks it.
    archives: {
        "linux-x64": { url: "https://builds.dotnet.microsoft.com/dotnet/Sdk/10.0.405/dotnet-sdk-10.0.405-linux-x64.tar.gz", sha256: "503f51433c556f1e9c7dacfd2f30d0c77fa4a4d0d9fb0d80859255a15f7fd56f", sha512: "04194d97c08e371b9a91fa0617ad23dc6b228d3f7c776201c01af1433d569f95f3f30c88c6617c3bbc70f54eb8b4c4333a8b02bdb3ec80fb684dce54e2a37da5" },
        "linux-arm64": { url: "https://builds.dotnet.microsoft.com/dotnet/Sdk/10.0.405/dotnet-sdk-10.0.405-linux-arm64.tar.gz", sha256: "3b0d8c79e3d1344218bc998a5e6bef2024a6d033826d246911a23d810097af69", sha512: "edd11c67120c01ca567547f5eaf018fbff6dad7f3bf09b2528b81f4e52c99aec931be3a486552578b988937ef3fabf7a097e9d9fdc91473c79503ae3cee8d7bb" },
        "darwin-x64": { url: "https://builds.dotnet.microsoft.com/dotnet/Sdk/10.0.405/dotnet-sdk-10.0.405-osx-x64.tar.gz", sha256: "760e29533f567fcf68635b7dcfb3518d268e2e1465986a50ce0a8f0a05a68610", sha512: "7bfabbb3225bf94932bbc22e2bd736b4198c4411845de25e0f20c890acc018d3748932e243110a378d328e4fef46869e484d74078b180fbf596f5ded22db77e5" },
        "darwin-arm64": { url: "https://builds.dotnet.microsoft.com/dotnet/Sdk/10.0.405/dotnet-sdk-10.0.405-osx-arm64.tar.gz", sha256: "e9a9245d260d7d1b988906d5758749454d2b1448fd3cabee219cf753eedcec32", sha512: "4930fde3d05c805ea811953d18fdad639dc5b06d865a24a5cbfa19552ec136b5cd30795d73c9cac5df4ec7e3f8c9236df154d2edb3ee3adbee0156f674cf4543" },
    },
};
/** The global.json pdd-kit writes in each .NET project of its own: `palcsSdkPin`'s SDK, and no other. */
const sdkGlobalJson = `${JSON.stringify({ sdk: { version: palcsSdkPin.version, rollForward: "disable" } })}\n`;
/** Where pdd-setup and CI install the pinned SDK, as a shell word, for messages: its own folder in pdd-kit's tools folder, one per tool and version. */
const dotnetSdkFolder = `"\${PDD_KIT_TOOLS_HOME:-$HOME/.pdd-kit/tools}/${palcsSdkPin.tool}/${palcsSdkPin.version}"`;
/**
 * The file an install of the pinned SDK writes in its folder once it has unpacked all of it, before it puts the folder in
 * place: the tools folder's SDK is taken, by setup and every build, only where it is.
 */
const sdkInstalledMark = ".pdd-kit-installed";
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
    // Only a folder an install finished unpacking (sdkInstalledMark) counts: one an install left unfinished can list the
    // SDK all the same.
    `pinned_sdk() { [ -f "$sdk/${sdkInstalledMark}" ] && sdks="$(${pinnedEnv} "$sdk/dotnet" --list-sdks 2>/dev/null)" && printf '%s\\n' "$sdks" | listed_sdk; }`,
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
 * Every NuGet package restoring pal-csharp's palcs at `palcsPin` brings in, with the SHA-256 of its .nupkg from
 * api.nuget.org. A build of palcs for pdd-kit's tool set stops unless it restores exactly these.
 */
const palcsPackages = [
    { id: "microsoft.bcl.asyncinterfaces", version: "8.0.0", sha256: "f5a5a68b03092ab2abf68843d4a4aea25dfbcbe8dd0f13c625cb779b6fc1927c" },
    { id: "microsoft.codeanalysis.analyzers", version: "3.11.0", sha256: "850da5e84e8f3b89bb8be66c7c5944c7ef7752c2cfa38218df00e4346d75fd2c" },
    { id: "microsoft.codeanalysis.common", version: "4.14.0", sha256: "9deff3c47dc6aa8181e0e7a69c4f28244946e666a2fbfebb01268aab098bd811" },
    { id: "microsoft.codeanalysis.csharp", version: "4.14.0", sha256: "e4cce3dd791860b9300d6875eebd4d11749b5f0c166103e23a6912325828d496" },
    { id: "microsoft.netcore.platforms", version: "1.1.0", sha256: "15e338d24b5c39b4099389cc612841eb51ff13c07bb4829f97d39b27420e7023" },
    { id: "netstandard.library", version: "2.0.3", sha256: "3eb87644f79bcffb3c0331dbdac3c7837265f2cdf58a7bfd93e431776f77c9ba" },
    { id: "system.buffers", version: "4.5.1", sha256: "c30b3dd2c7e2f4cee4b823d692fd42118309b42ab1f5007f923d329a5b0d6b12" },
    { id: "system.collections.immutable", version: "9.0.0", sha256: "fbaab954c7a87396e6e1616ca15ea705703d755e696bf3b8c96fa039d8bcc9a7" },
    { id: "system.memory", version: "4.5.5", sha256: "10f43da352a29fb2b3188e4edd4dcf5100194c8b526e4f61fe2e2b5623775a22" },
    { id: "system.numerics.vectors", version: "4.4.0", sha256: "6ae5d02b67e52ff2699c1feb11c01c526e2f60c09830432258e0809486aabb65" },
    { id: "system.numerics.vectors", version: "4.5.0", sha256: "a9d49320581fda1b4f4be6212c68c01a22cdf228026099c20a8eabefcf90f9cf" },
    { id: "system.reflection.metadata", version: "9.0.0", sha256: "6af1166dc0a1ed7829b127ac9d1dff4a0c568bfe82e4ec6347cf497ff49f4634" },
    { id: "system.runtime.compilerservices.unsafe", version: "4.5.3", sha256: "96764c52a44ee1161151e48ef07489f72047a851cb55b99e9f01d6908536d1a9" },
    { id: "system.runtime.compilerservices.unsafe", version: "6.0.0", sha256: "6c41b53e70e9eee298cff3a02ce5acdd15b04125589be0273f0566026720a762" },
    { id: "system.text.encoding.codepages", version: "7.0.0", sha256: "782293570ba60f4e7564472825c0d54469c8180b04bcaa5f1f7c9d2a5b87c66a" },
    { id: "system.text.encodings.web", version: "8.0.0", sha256: "21442442457da68d4b0b442caab8a5ab03733ef9dcfb8795beafa10afabc7ef1" },
    { id: "system.text.json", version: "8.0.5", sha256: "c8ac68e78c39a1d593ea73ebb9456c697e77a0f45efa02b31af2e79f1b703faf" },
    { id: "system.threading.tasks.extensions", version: "4.5.4", sha256: "a304a963cc0796c5179f9c6b7d8022bbce3b2fa7c029eb6196f631f7b462d678" },
];
/**
 * The lines that stop pal-csharp's install first, before it downloads anything, on a machine its Z3 has no build for
 * (see palcsFStar), such as a Linux whose C library is musl.
 */
const palcsGuard = [systemProgramLine, systemLine, buildGuardLine(`pal-csharp's Z3 ${palcsFStar.z3}`, Object.keys(palcsFStar.z3Builds))];
/** Where pdd-setup checks pal-csharp out and builds it, under the project, git-ignored. */
const palcsCheckout = ".pdd-kit/vendor/pal-csharp";
/**
 * The Homebrew formulae F*'s source build needs on macOS, as F*'s own macOS build installs them
 * (FStarLang/FStar's .github/workflows/build-macos.yml: `brew install opam bash gnu-getopt coreutils gnu-sed make`, then
 * `gmake`). Above all GNU make 4.2 or later: karamel's visitors.mk reads `.SHELLSTATUS`, which macOS's own make 3.81
 * never sets, so with it F*'s build stops at "'ocamlfind query' failed, please install OCaml". opam installs the
 * libraries' own system packages (GMP and the rest) through Homebrew too.
 */
const macosBuildFormulae = ["bash", "gnu-getopt", "coreutils", "gnu-sed", "make"];
/**
 * The sh function that, on macOS, installs the {@link macosBuildFormulae} Homebrew lacks, saying which and why first,
 * and puts their GNU programs (`make`, coreutils', `sed`, `getopt` and `bash`) first on PATH for F*'s build. When none
 * is missing it installs nothing. A Mac with no brew on PATH stops it, with the commands that install them.
 */
const macosBuildToolsLine = [
    "macos_build_tools() {",
    sh `brew="$(command -v brew)" || { printf '%s\\n' "F*'s build on macOS needs GNU make 4.2 or later (macOS's own make 3.81 stops it) and GNU's bash, getopt, coreutils and sed, from Homebrew, and there is no brew on PATH, so pal-csharp was not installed. Install Homebrew (brew.sh), run: brew install "${macosBuildFormulae.join(" ")}", then run setup again." >&2; exit 1; };`.text,
    "missing=;",
    sh `for formula in ${macosBuildFormulae}; do "$brew" list --versions "$formula" >/dev/null 2>&1 || missing="$missing $formula"; done;`.text,
    `[ -z "$missing" ] || { printf '%s\\n' "F*'s build on macOS needs GNU make 4.2 or later (macOS's own make 3.81 stops it) and GNU's bash, getopt, coreutils and sed, so setup installs the Homebrew formulae of those that are missing:$missing"; HOMEBREW_NO_AUTO_UPDATE=1 "$brew" install $missing || {`,
    // Homebrew builds no packages for some Macs (Intel macOS 26, which it supports at Tier 3): what it couldn't pour, it
    // builds from source.
    'unpoured=; for formula in $missing; do "$brew" list --versions "$formula" >/dev/null 2>&1 || unpoured="$unpoured $formula"; done;',
    `[ -z "$unpoured" ] || { printf '%s\\n' "Homebrew has no ready-built package of$unpoured for this Mac, so setup builds them from source, which takes some minutes"; HOMEBREW_NO_AUTO_UPDATE=1 "$brew" install --build-from-source $unpoured; }; }; };`,
    // Each folder comes from its own `brew --prefix`, whose failure stops it, and goes on PATH only when that prefix is
    // absolute and not just "/", and the folder under it is there.
    `brew_folder() { prefix="$("$brew" --prefix "$1")" && case "$prefix" in (/?*) folder="$prefix/$2"; [ -d "$folder" ] ;; (*) false ;; esac || { printf '%s\\n' "Homebrew's $1 has no folder $2 under the prefix brew names for it ('$prefix'), so pal-csharp was not installed" >&2; exit 1; }; };`,
    'for formula in make coreutils gnu-sed; do brew_folder "$formula" libexec/gnubin; PATH="$folder:$PATH"; done;',
    'brew_folder gnu-getopt bin; PATH="$folder:$PATH";',
    'brew_folder bash bin; PATH="$folder:$PATH";',
    "export PATH;",
    "}",
].join(" ");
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
    { tool: "fstar", version: palcsFStar.commit, source: "pal-csharp's tools/fstar-source.txt: FStarLang/FStar PR #4798 merged with master, built by make tools with its own libraries' proofs admitted (ADMIT=1), as F*'s release builds are" },
    { tool: "z3", version: palcsFStar.z3, source: "pal-csharp's tools/fstar-source.txt" },
];
/** Microsoft's archive of the pinned SDK for `platform` (see palcsSdkPin). */
const sdkArchive = (platform) => palcsSdkPin.archives[platform];
/**
 * The .NET SDK pdd-kit pins (`palcsSdkPin`), for setup and CI alike, from Microsoft's archive of it for the machine, when
 * that exact SDK isn't installed: the archive is checked against its pinned SHA-256 before it's unpacked. It's the first
 * of pal-csharp's installs, so on a machine its Z3 has no build for it stops first (see palcsGuard). It goes into its own folder in pdd-kit's tools folder (`dotnetSdkFolder`), where palcs's build and
 * pdd-kit's own .NET projects take it from, never onto PATH: a system dotnet without it can stay first there.
 */
const dotnetInstall = {
    lock: palcsSdkPin,
    argv: [posixSh, "-c", [
            ...palcsGuard,
            ...absolutePathLines,
            ...pinnedSdkLines,
            "pinned_sdk && exit 0",
            `sdks="$(command dotnet --list-sdks 2>/dev/null)" && printf '%s\\n' "$sdks" | listed_sdk && exit 0`,
            // Microsoft's archive of the pinned SDK for this machine, in a file of this run's own, unpacked into the pinned
            // folder only when it has the pinned SHA-256.
            sh `case "$system" in (Linux-x86_64) url=${sdkArchive("linux-x64").url} pinned=${sdkArchive("linux-x64").sha256} ;; (Linux-aarch64 | Linux-arm64) url=${sdkArchive("linux-arm64").url} pinned=${sdkArchive("linux-arm64").sha256} ;; (Darwin-x86_64) url=${sdkArchive("darwin-x64").url} pinned=${sdkArchive("darwin-x64").sha256} ;; (Darwin-arm64) url=${sdkArchive("darwin-arm64").url} pinned=${sdkArchive("darwin-arm64").sha256} ;; (*) printf '%s (%s)\\n' ${`.NET SDK ${palcsSdkPin.version} has no archive pdd-kit pins for this machine`} "$system" >&2; exit 1 ;; esac`.text,
            'archive="$(system_run mktemp)"',
            'staging=""',
            `trap 'system_run rm -f "$archive"; [ -z "$staging" ] || system_run rm -rf "$staging"' EXIT`,
            'curl -fsSL "$url" -o "$archive" || exit 1',
            'sum="$(system_run sha256sum "$archive" 2>/dev/null || system_run shasum -a 256 "$archive")" || sum=""',
            `[ "\${sum%% *}" = "$pinned" ] || { printf '%s has SHA-256 %s, not the %s pdd-kit pins, so the .NET SDK was not installed\\n' "$url" "\${sum%% *}" "$pinned" >&2; exit 1; }`,
            // Unpacked into a new folder beside the pinned one, marked finished once tar has unpacked all of it, and only then
            // put in the pinned one's place: an unpacking cut short leaves nothing there, and the next setup starts again.
            'system_run mkdir -p "${sdk%/*}" && staging="$(system_run mktemp -d "${sdk%/*}/.unpacking.XXXXXX")" || exit 1',
            `system_run tar -xzf "$archive" -C "$staging" || { printf '%s could not be unpacked whole, so the .NET SDK was not installed\\n' "$url" >&2; exit 1; }`,
            sh `: > "$staging"/${sdkInstalledMark} || exit 1`.text,
            '{ { [ ! -e "$sdk" ] && [ ! -L "$sdk" ]; } || system_run rm -rf "$sdk"; } && system_run mv "$staging" "$sdk" && staging="" || exit 1',
        ].join("\n")],
};
/**
 * opam's own release binary for each platform pal-csharp's Z3 has a build for (see palcsFStar), by its SHA-256: what
 * pdd-kit downloads, checks and runs where a machine has no opam. Each file's SHA-512 is the one opam's own install
 * script lists for it (shell/install.sh at 670a1898880ff856291536db9c108f4aaa3bc34b). `commit` is the commit its tag names.
 */
const opamPin = {
    tool: "opam",
    version: "2.3.0",
    commit: "e13109411952d4f723a165c2a24b8c03c4945041",
    source: "https://github.com/ocaml/opam/releases/tag/2.3.0",
    binaries: {
        "linux-x64": { url: "https://github.com/ocaml/opam/releases/download/2.3.0/opam-2.3.0-x86_64-linux", sha256: "324e78e3f33efeba279aacf9f9610cfec7b2df7d7e0e1640f75f09de85f96cc9" },
        "linux-arm64": { url: "https://github.com/ocaml/opam/releases/download/2.3.0/opam-2.3.0-arm64-linux", sha256: "c363d070b1771b6830c6806eb9fd5ff1a54d0fe97bf389cd2dff20b6d203b2ad" },
        "darwin-x64": { url: "https://github.com/ocaml/opam/releases/download/2.3.0/opam-2.3.0-x86_64-macos", sha256: "9cf6031b599c862f0a0886f2b0354bb80cd8cad21a349c7894e55fac54209c83" },
        "darwin-arm64": { url: "https://github.com/ocaml/opam/releases/download/2.3.0/opam-2.3.0-arm64-macos", sha256: "b35efa25668996f8df807b57b571aaccb5a6f78395cbefd32a3860df6d3eef39" },
    },
};
const opamBinary = (platform) => opamPin.binaries[platform];
/**
 * The lines that put opam in ~/.local/bin and on PATH where there is none: `opamPin`'s binary for the machine they run
 * on, read from `uname` and, on Linux, its C library (systemLine). A machine `opamPin` has no binary for stops them
 * before anything is downloaded, and so does a folder named ~/.local/bin/opam. Every program they run is the system's
 * own, found by system.ts's `system_program` and `system_run`, never by PATH. They download it with curl, reading no
 * curl configuration file (`--disable`, which curl takes only as its first argument), over https, into a new file
 * beside where it goes; check its SHA-256; and only when it is the one `opamPin` lists, rename it to ~/.local/bin/opam
 * with perl. Its rename is rename(2)'s, which replaces a file of that name whole and fails on a folder there, as `mv`
 * doesn't: `mv` moves a file into a folder. perl runs with an empty environment and no sitecustomize.pl (`env -i`,
 * `-f`), so no PERL5OPT, library path or startup file of the caller's runs any code.
 */
const opamLines = [
    "if ! command -v opam >/dev/null 2>&1; then",
    systemProgramLine,
    systemLine,
    sh `case "$system" in (Linux-x86_64) url=${opamBinary("linux-x64").url} pinned=${opamBinary("linux-x64").sha256} ;; (Linux-aarch64 | Linux-arm64) url=${opamBinary("linux-arm64").url} pinned=${opamBinary("linux-arm64").sha256} ;; (Darwin-x86_64) url=${opamBinary("darwin-x64").url} pinned=${opamBinary("darwin-x64").sha256} ;; (Darwin-arm64) url=${opamBinary("darwin-arm64").url} pinned=${opamBinary("darwin-arm64").sha256} ;; (*) printf '%s (%s)%s\\n' ${`opam ${opamPin.version} has no build for this machine`} "$system" ${`, so nothing was installed: pdd-kit installs it on ${platformsText(Object.keys(opamPin.binaries))}. Install opam yourself, then run this again`} >&2; exit 1 ;; esac`.text,
    `perl="$(system_program perl)" || { echo "there is no perl in the system's folders, which installs opam by its exact name, so opam was not installed" >&2; exit 1; }`,
    'bin="$HOME/.local/bin"',
    `[ ! -d "$bin/opam" ] || { printf '%s is a folder, so opam was not installed there\\n' "$bin/opam" >&2; exit 1; }`,
    'system_run mkdir -p "$bin"',
    'new="$(system_run mktemp "$bin/.opam.XXXXXX")"',
    `trap 'system_run rm -f "$new"' EXIT`,
    `system_run curl --disable --proto '=https' --tlsv1.2 -sSfL -o "$new" "$url"`,
    'sum="$(system_run sha256sum "$new" 2>/dev/null || system_run shasum -a 256 "$new")"',
    `[ "\${sum%% *}" = "$pinned" ] || { printf '%s has SHA-256 %s, not the %s pdd-kit pins, so it was not installed\\n' "$url" "\${sum%% *}" "$pinned" >&2; exit 1; }`,
    'system_run chmod +x "$new"',
    `system_run env -i "$perl" -f -e 'rename $ARGV[0], $ARGV[1] or die "$ARGV[1]: $!, so opam was not installed there\\n"' "$new" "$bin/opam" || exit 1`,
    'export PATH="$bin:$PATH"',
    "fi",
];
/**
 * The lines, after `d` names pal-csharp's checkout, that define `fstar_built`, which succeeds when pal-csharp's F* at the
 * pin is built there: its fstar.exe, an executable file, and the commit install-fstar.sh recorded in
 * tools/fstar/version.txt is palcsFStar's.
 * Then `make tools` builds nothing (install-fstar.sh checks the same), so neither OCaml nor opam is needed: in another
 * install in the same project, or in CI that restored tools/fstar from its cache (see index.ts's CI steps).
 */
const fstarBuiltLines = [
    // version.txt is read with the shell's own read, so no program is looked up on PATH: ocamlInstall calls this before
    // it keeps only PATH's absolute folders. It's read whole, as install-fstar.sh compares it (`$(cat …)`, trailing
    // newlines dropped): its first line is the pinned commit and every line after it is empty.
    sh `fstar_built() { [ -f "$d/tools/fstar/bin/fstar.exe" ] && [ -x "$d/tools/fstar/bin/fstar.exe" ] && [ -f "$d/tools/fstar/version.txt" ] || return 1; first=1; same=1; while IFS= read -r line || [ -n "$line" ]; do if [ "$first" = 1 ]; then [ "$line" = ${palcsFStar.commit} ] || same=0; first=0; else [ -z "$line" ] || same=0; fi; done < "$d/tools/fstar/version.txt"; [ "$first" = 0 ] && [ "$same" = 1 ]; }`.text,
];
/**
 * opam (see opamLines), a switch with OCaml 5.3.0, and the packages pal-csharp's CI installs before its F* source build;
 * nothing where pal-csharp's F* at the pin is already built (see fstarBuiltLines), which needs no OCaml.
 */
const ocamlInstall = {
    lock: { tool: "ocaml", version: "5.3.0" },
    argv: [posixSh, "-c", [
            "set -eu",
            sh `d=${palcsCheckout}`.text,
            ...fstarBuiltLines,
            "if fstar_built; then exit 0; fi",
            ...opamLines,
            "[ -d \"${OPAMROOT:-$HOME/.opam}\" ] || opam init --bare --yes --disable-sandboxing --no-setup",
            `opam switch list --short | grep -qx ${opamSwitch} || opam switch create ${opamSwitch} 5.3.0 --yes`,
            // `unsafe-yes` lets opam install the system packages they need (libgmp-dev for zarith) through the system's package manager instead of stopping to ask.
            `opam install --switch ${opamSwitch} --yes --confirm-level=unsafe-yes ${opamPackages.join(" ")}`,
        ].join("\n")],
};
/**
 * The curl make tools runs with, first on PATH: a Z3 file F*'s get_fstar_z3.sh asks for, from Z3's releases or its
 * repository, is downloaded only when palcsFStar pins it, by the curl `pdd_kit_curl` names (PATH's, from before make
 * tools), and kept only when its SHA-256 is the pinned one: else it's removed, and curl fails, before anything unpacks
 * it. Any other address, such as one of opam's, goes to that curl as it is.
 */
const z3Curl = [
    "#!/bin/sh",
    systemProgramLine,
    `[ -n "\${pdd_kit_curl:-}" ] || { echo "there is no curl on PATH, which downloads Z3 for F*'s build" >&2; exit 1; }`,
    'url=""',
    'out=""',
    'prev=""',
    'for arg in "$@"; do',
    '    [ "$prev" != -o ] || out="$arg"',
    '    case "$arg" in (https://github.com/Z3Prover/*|https://raw.githubusercontent.com/Z3Prover/*) url="$arg" ;; esac',
    '    prev="$arg"',
    "done",
    '[ -n "$url" ] || exec "$pdd_kit_curl" "$@"',
    'case "$url" in',
    ...[...Object.values(palcsFStar.z3Builds), ...palcsFStar.z3Downloads].map(file => sh `(${file.url}) pinned=${file.sha256} ;;`.text),
    `(*) printf '%s is a Z3 file pdd-kit doesn'"'"'t pin, so it wasn'"'"'t downloaded\\n' "$url" >&2; exit 1 ;;`,
    "esac",
    `[ -n "$out" ] || { printf '%s was asked for with no -o, so it wasn'"'"'t downloaded\\n' "$url" >&2; exit 1; }`,
    '"$pdd_kit_curl" "$@" || exit',
    'sum="$(system_run sha256sum "$out" 2>/dev/null || system_run shasum -a 256 "$out" 2>/dev/null)" || sum=""',
    `[ "\${sum%% *}" = "$pinned" ] || { system_run rm -f "$out"; printf '%s has SHA-256 %s, not the %s pdd-kit pins, so it was removed before anything unpacked it\\n' "$url" "\${sum%% *}" "$pinned" >&2; exit 1; }`,
];
/** The SHA-256 of the `bin/z3` in pal-csharp's Z3 build for `platform` (see palcsFStar). */
const z3Pinned = (platform) => palcsFStar.z3Builds[platform].z3;
/** git's variables that name a repository or its config, as `git rev-parse --local-env-vars` lists them. */
const gitRepositoryVariables = ["GIT_ALTERNATE_OBJECT_DIRECTORIES", "GIT_CONFIG", "GIT_CONFIG_PARAMETERS", "GIT_CONFIG_COUNT", "GIT_OBJECT_DIRECTORY", "GIT_DIR", "GIT_WORK_TREE", "GIT_IMPLICIT_WORK_TREE", "GIT_GRAFT_FILE", "GIT_INDEX_FILE", "GIT_NO_REPLACE_OBJECTS", "GIT_REPLACE_REF_BASE", "GIT_PREFIX", "GIT_SHALLOW_FILE", "GIT_COMMON_DIR"];
/** pal-csharp at its pinned commit under .pdd-kit/vendor/pal-csharp, its F* built from source (`make tools`, about 35 minutes on a 4-core runner, and nothing when it is already built there), `palcs` (`dotnet build Pal.slnx`) and its Pulse library (`make lib`). */
const palcsInstall = {
    lock: palcsPin,
    argv: [posixSh, "-c", [
            "set -eu",
            // Every program below comes from PATH's absolute folders, so after the cd into the checkout a `dotnet` there never
            // runs; and with no CDPATH, that cd enters the checkout and no folder of the same name elsewhere.
            ...absolutePathLines,
            "unset CDPATH",
            `d=${palcsCheckout}`,
            // git reads the repository these name, wherever the folder it runs in is (git rev-parse --local-env-vars lists them):
            // none of them reaches git here.
            sh `unset ${gitRepositoryVariables}`.text,
            // Every write below goes into the checkout: none of the folders on the way to it, or to what git and F*'s install
            // write there, is a link that could take a write elsewhere.
            `stop_at_links() { for p in .pdd-kit .pdd-kit/vendor "$d" "$d/.git" "$d/tools" "$d/tools/fstar" "$d/tools/fstar/bin" "$d/tools/fstar/bin/fstar.exe" "$d/tools/fstar/version.txt" "$d/tools/fstar-src"; do if [ -L "$p" ]; then printf '%s is a link, so the install stopped before it wrote anything through it\\n' "$p" >&2; exit 1; fi; done; }`,
            "stop_at_links",
            // A .git that isn't a folder, such as a file naming another repository's, would have git write there.
            `[ ! -e "$d/.git" ] || [ -d "$d/.git" ] || { printf '%s is not a folder, so the install stopped before git wrote through it\\n' "$d/.git" >&2; exit 1; }`,
            // A repository made in place, not a clone, so a tools/fstar that CI restored from its cache into the folder first
            // stays: git ignores it, and a clone refuses a folder that isn't empty.
            `[ -d "$d/.git" ] || git init --quiet "$d"`,
            // The repository git finds in a folder is the folder's own: its work tree is the folder, and its git folder and
            // common folder are the folder's .git, so no core.worktree, commondir or .git file takes git's writes elsewhere.
            // Every path is absolute, so CDPATH plays no part: git's relative common folder is read from the folder's own path,
            // as `--path-format=absolute` (git 2.31 on) would print it.
            `git_own() { top="$(cd "$PWD/$1" && pwd -P)" && common="$(git -C "$PWD/$1" rev-parse --git-common-dir)" && case "$common" in (/*) ;; (*) common="$PWD/$1/$common" ;; esac && [ "$(git -C "$PWD/$1" rev-parse --show-toplevel)" = "$top" ] && [ "$(git -C "$PWD/$1" rev-parse --absolute-git-dir)" = "$top/.git" ] && [ "$(cd "$common" && pwd -P)" = "$top/.git" ] || { printf '%s is not a git repository of its own, so the install stopped before git wrote to it\\n' "$1" >&2; exit 1; }; }`,
            'git_own "$d"',
            `git -C "$d" remote get-url origin >/dev/null 2>&1 || git -C "$d" remote add origin https://github.com/FStarLang/pal-csharp`,
            `git -C "$d" fetch --quiet origin ${palcsPin.version}`,
            `git -C "$d" checkout --quiet --detach ${palcsPin.version}`,
            ...fstarBuiltLines,
            // make tools and install-fstar.sh write in the checkout's tools/fstar and build in its tools/fstar-src, after git
            // wrote the checkout: none of the folders on the way is a link that could take a write elsewhere (checked again
            // now that the checkout's files are there).
            "stop_at_links",
            // OCaml is needed only to build F*.
            "if ! fstar_built; then",
            `eval "$(opam env --switch ${opamSwitch} --set-switch)"`,
            "fi",
            // FSTAR_SRC, which would name another build folder, and git's variables are unset after opam's environment, which
            // could set them; and the F* source repository install-fstar.sh builds in again is the folder's own.
            "unset FSTAR_SRC",
            sh `unset ${gitRepositoryVariables}`.text,
            // opam's environment rewrites PATH: keep only its absolute folders again before anything else runs.
            ...absolutePathLines,
            // On macOS, F* builds with Homebrew's GNU make and GNU tools first on PATH (macosBuildFormulae).
            systemProgramLine,
            systemLine,
            macosBuildToolsLine,
            'if ! fstar_built; then case "$system" in Darwin-*) macos_build_tools ;; esac; fi',
            '[ ! -e "$d/tools/fstar-src/.git" ] || git_own "$d/tools/fstar-src"',
            // pal-csharp's F* build makes a merge commit with a fixed identity and date, so `fstar.exe --version` names the
            // pinned result; it runs without the user's global or system git configuration, which could sign the merge and
            // change its hash.
            // FSTAR_OPAM_DEPS=1 has pal-csharp's script install F*'s own opam dependencies (memtrace and the rest) first.
            // ADMIT=1 has F*'s build skip the proofs of its own libraries (ulib and Pulse's, `--admit_smt_queries true`), as the
            // F* team builds its release and nightly binaries (`make package ADMIT=1`): those libraries are trusted as F*
            // ships them. Every proof of the project's own, and of pal-csharp's Pulse library (`make lib`), is still checked.
            // make would decide by timestamps alone, and leave an F* that isn't the pinned build but is newer than the pin file.
            // `-W tools/install-fstar.sh` (which make never passes to the makes it starts) has it run install-fstar.sh each
            // time, which decides by the pinned commit: it builds nothing when F* at the pin is there, and the pinned F* when it
            // isn't.
            // F*'s get_fstar_z3.sh downloads Z3 in make tools, for F*'s own build and for tools/fstar, with no check of its
            // own: make tools runs with z3Curl first on PATH, which keeps a Z3 file only when it's the one pdd-kit pins.
            systemProgramLine,
            'pdd_kit_curl="$(command -v curl || :)"',
            "export pdd_kit_curl",
            'z3_curl="$(system_run mktemp -d)"',
            `trap 'system_run rm -rf "$z3_curl"' EXIT`,
            `system_run cat > "$z3_curl/curl" <<'PDD_KIT_Z3_CURL'`,
            ...z3Curl,
            "PDD_KIT_Z3_CURL",
            'system_run chmod +x "$z3_curl/curl"',
            'PATH="$z3_curl:$PATH" FSTAR_OPAM_DEPS=1 OPAMCONFIRMLEVEL=unsafe-yes GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1 ADMIT=1 make -C "$d" -W tools/install-fstar.sh tools',
            `fstar_built || { echo "pal-csharp's F* in $d/tools/fstar isn't the pinned build after make tools, so nothing more was installed" >&2; exit 1; }`,
            // palcs builds with the pinned SDK alone: its global.json in the checkout, read from there, by the pinned folder's
            // dotnet when it has that SDK. pal-csharp doesn't track global.json, so a checkout can hold a link of that name.
            // The system's perl enters the checkout once, so each name below is found in that folder, makes a new file there
            // (O_EXCL, so never one that is there, a link included), writes it through the handle it made it with, and renames
            // it to global.json with rename(2), which replaces a link of that name, never what it names, and fails on a folder
            // there.
            systemProgramLine,
            `perl="$(system_program perl)" || { echo "there is no perl in the system's folders, which writes palcs's global.json by its exact name, so palcs was not built" >&2; exit 1; }`,
            `system_run env -i "$perl" -f -e 'use Fcntl; my ($dir, $text) = @ARGV; chdir $dir or die "$dir: $!, so palcs was not built\\n"; my ($fh, $name); for (1 .. 100) { $name = ".global.json.$$." . int(rand(1e9)); last if sysopen($fh, $name, O_WRONLY | O_CREAT | O_EXCL | O_NOFOLLOW, 0644); die "$dir/$name: $!, so palcs was not built\\n" unless $!{EEXIST}; undef $fh; } die "$dir: no new file could be made there, so palcs was not built\\n" unless $fh; unless ((print {$fh} $text, "\\n") && close $fh) { my $e = $!; unlink $name; die "$dir/$name: $e, so palcs was not built\\n"; } rename $name, "global.json" or do { my $e = $!; unlink $name; die "$dir/global.json: $e, so palcs was not built\\n" };' "$d" '${sdkGlobalJson.trim()}' || exit 1`,
            // F* proves with the Z3 that make tools put in tools/fstar/lib/fstar/z3-5.3.0, which F*'s get_fstar_z3.sh downloads
            // with no check of its own, and which CI may restore from its cache: palcs is built only where its bin/z3 is the
            // one pdd-kit pins for this machine (palcsFStar's z3Builds).
            systemLine,
            sh `case "$system" in (Linux-x86_64) z3_pinned=${z3Pinned("linux-x64")} ;; (Linux-aarch64 | Linux-arm64) z3_pinned=${z3Pinned("linux-arm64")} ;; (Darwin-x86_64) z3_pinned=${z3Pinned("darwin-x64")} ;; (Darwin-arm64) z3_pinned=${z3Pinned("darwin-arm64")} ;; (*) z3_pinned="(none)" ;; esac`.text,
            sh `z3="$d/tools/fstar/lib/fstar/z3-"${palcsFStar.z3}"/bin/z3"`.text,
            'z3_sum="$(system_run sha256sum "$z3" 2>/dev/null || system_run shasum -a 256 "$z3" 2>/dev/null)" || z3_sum="(unreadable)"',
            sh `[ "\${z3_sum%% *}" = "$z3_pinned" ] || { printf '%s has SHA-256 %s, not the %s pdd-kit pins for Z3 %s on this machine, so palcs was not built\\n' "$z3" "\${z3_sum%% *}" "$z3_pinned" ${palcsFStar.z3} >&2; exit 1; }`.text,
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
return { palcsPin, palcsFStar, palcsFStarBuild, dotnetRuntimePin, palcsSdkPin, sdkGlobalJson, dotnetSdkFolder, sdkInstalledMark, palcsLines, palcsPackages, palcsCheckout, opamSwitch, palcsPaths, pins, dotnetInstall, opamPin, ocamlInstall, palcsInstall, palcsSmoke };
})();

// backends/pulse-csharp/dotnet.ts
const module_backends_pulse_csharp_dotnet = (() => {
const { commandProgram, notOnPath, spawnProgram } = module_program_launch;
const { readDotnetSdks } = module_readers_dotnet_sdks;
const { programOnPath } = module_backends_path_program;
const { toolsHome } = module_backends_tools_home;
const { dotnetSdkFolder, palcsSdkPin, sdkGlobalJson, sdkInstalledMark } = module_backends_pulse_csharp_setup;
const { printedTail } = module_workflows_lib_printed_path;
/** How to get the pinned SDK, for a refusal. */
const sdkInstallHint = `install .NET SDK ${palcsSdkPin.version} exactly (pdd-setup does: it unpacks Microsoft's archive of that SDK, which ${palcsSdkPin.source} lists, into ${dotnetSdkFolder}, the folder pdd-kit takes it from, once the archive has the SHA-256 pdd-kit pins), or put a dotnet that has it on PATH`;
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
    // A folder an install left unfinished can list the SDK all the same: only one it finished counts (see setup.ts).
    if (!existsSync(pinned) || !existsSync(join(dotnetSdkHome(env), sdkInstalledMark)))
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
            const said = version.code === 0 ? `runs SDK ${printedTail(reported) || "(nothing)"}` : `can't run it: ${printedTail((version.stdout + version.stderr).trim().split("\n").slice(-2).join(" "))}`;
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
    return version.code === 0 && version.stdout.trim() ? printedTail(version.stdout.trim()) : `unknown (dotnet --version exited ${version.code ?? "without starting"})`;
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
 *   the C# compiler reads both (see `markersProgram`), a `[Lemma]` that build keeps (no `[Conditional]`, or one on a
 *   symbol it defines, by the compiler's binding of the attribute, so no alias, target or layout hides it), and `[Wrapping]`
 *   where that build checks overflow, since it throws where palcs takes the arithmetic to wrap;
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
const { printedPath, printedTail, printedText } = module_workflows_lib_printed_path;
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
 * compilation has that isn't ghost or a trust marker; a [Lemma] the build keeps, with no [Conditional] or one on a symbol
 * it defines, and any [Lemma] on a local function or a lambda; and an error the build has. A ghost member may be absent
 * from the build: what would call it there binds to nothing or to another member, which the bindings compared find.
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
    // The framework's own Array.Empty<T>(), as the compiler knows it: corlib's System.Array, never a type that only shares its name.
    return value is InvocationExpressionSyntax { ArgumentList.Arguments.Count: 0 } call && model.GetSymbolInfo(call).Symbol is IMethodSymbol { Name: "Empty", IsStatic: true, Arity: 1, Parameters.Length: 0, ContainingType.SpecialType: SpecialType.System_Array };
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
// The [Conditional] symbols the compiler reads on a method: an attribute named System.Diagnostics.ConditionalAttribute
// that the compiler takes for the conditional, by its constructor taking one string (Roslyn's
// AttributeDescription.ConditionalAttribute), whatever assembly declares it; one of that name with another constructor
// erases nothing.
List<string> Conditions(ISymbol? symbol) => symbol is IMethodSymbol method
    ? (method.ReducedFrom ?? method).OriginalDefinition.GetAttributes().Where(a => a.AttributeClass?.ToDisplayString() == "System.Diagnostics.ConditionalAttribute" && a.AttributeConstructor is { Parameters.Length: 1 } constructor && constructor.Parameters[0].Type.SpecialType == SpecialType.System_String).Select(a => a.ConstructorArguments.FirstOrDefault().Value as string).OfType<string>().ToList()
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
        // A [Lemma], however its attribute is written, runs in the build unless it has a [Conditional] and every one names
        // a symbol the build leaves undefined, in the project and in its own file: C# keeps a call when any is defined.
        var lemmaConditions = Conditions(symbol);
        if (HasPalAttribute(symbol, "LemmaAttribute") && (lemmaConditions.Count == 0 || lemmaConditions.Any(c => releaseSymbols.Contains(c) || Defined(buildTree!, c)))) Print("drift", node.GetLocation(), Named(node, symbol), $"it is a [Lemma] that {buildName} keeps: it has no [Conditional], or one names a symbol that build defines, so calls to it run there");
        if (!palMembers.TryGetValue(key, out var pal)) { Print("drift", node.GetLocation(), Named(node, symbol), $"{buildName} compiles it, and palcs's compilation has no such member"); continue; }
        // A member ghost in one and not the other runs where the proof took it for ghost, or the reverse.
        var (palGhost, builtGhost) = (GhostMember(pal.Symbol, buildTree), GhostMember(symbol, buildTree));
        if (palGhost != builtGhost) { Print("drift", node.GetLocation(), Named(pal.Node, pal.Symbol), $"it is {Why(pal.Symbol)} in palcs's compilation and {(builtGhost ? Why(symbol) : "ordinary code")} in {buildName}"); continue; }
        if (palGhost) continue;
        var (palTokens, builtTokens) = (Tokens(pal.Node), Tokens(node));
        if (!palTokens.Select(t => t.Text).SequenceEqual(builtTokens.Select(t => t.Text))) Differs(palTokens, builtTokens, Named(pal.Node, pal.Symbol));
        else Bound(pal.Node, palModel, node, buildModel!, Named(pal.Node, pal.Symbol));
    }
    // A local function or a lambda is no member, so the loop above never reads a [Lemma] on one: the build keeps such a
    // lemma's calls unless the [Conditional] rule above holds for it too, which the gate doesn't check there.
    if (buildTree is not null)
        foreach (var function in buildTree.GetRoot().DescendantNodes().Where(n => n is LocalFunctionStatementSyntax or AnonymousFunctionExpressionSyntax))
        {
            var bound = function is LocalFunctionStatementSyntax local ? buildModel!.GetDeclaredSymbol(local) : buildModel!.GetSymbolInfo(function).Symbol;
            if (HasPalAttribute(bound, "LemmaAttribute")) Print("drift", function.GetLocation(), bound?.ToDisplayString() ?? function.Kind().ToString(), "it is a [Lemma] on a local function or a lambda, which the gate reads only on a member; make it a member with [Conditional(\\"PAL\\")]");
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
            throw new Error(`${printedPath(dir)} holds ${projects.length} projects, so which one compiles ${printedPath(file)} can't be told`);
        if (dir === root || dirname(dir) === dir)
            throw new Error(`no project above ${printedPath(file)} compiles it`);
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
        return `dotnet msbuild can't evaluate the Release build of ${csproj}: ${printedTail((evaluated.stdout + evaluated.stderr).trim().split("\n").slice(-3).join(" "))}`;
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
 * member drifts from what that build compiles, by a program built against the pal-csharp checkout's compiler; or why
 * they can't be read. The program is built for each read in a folder of the read's own, which mkdtemp makes for this
 * user alone, and removed after, so no program a checkout, a repository or an earlier run left is ever run: what it
 * prints is the source of the account's obligations, and an empty answer would say a file holds nothing to verify. The
 * build reads none of the repository's .NET settings: its own global.json pins the .NET SDK pdd-kit pins, with no
 * roll-forward, and no Directory.Build, Directory.Packages, .editorconfig or .globalconfig file or MSBuild response file
 * above its folder is read. NuGet's configuration still applies, though the program has no package to restore. Its
 * .csproj names palcs's assemblies by absolute path, from `home` read in the folder pdd-kit runs in, since a relative
 * one would be read from the program's own folder.
 */
async function boundMarkers(home, files, cwd, build) {
    const bin = palcsBin(resolve(home));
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
    let dotnet;
    try {
        dotnet = await dotnetSdk();
    }
    catch (error) {
        return error instanceof Error ? error.message : String(error);
    }
    const project = await mkdtemp(join(tmpdir(), "pdd-kit-trust-markers-"));
    const program = join(project, "bin", "TrustMarkers.dll");
    let read;
    try {
        await writeFile(join(project, "TrustMarkers.csproj"), csproj);
        await writeFile(join(project, "Program.cs"), markersProgram);
        await writeFile(join(project, "global.json"), globalJson);
        const built = await runIn([dotnet, "build", join(project, "TrustMarkers.csproj"), "-o", join(project, "bin"), ...options], project, dotnetEnv(dotnet));
        if (built.code !== 0)
            return `the program that reads palcs's compilation doesn't build against ${bin}: ${printedTail((built.stdout + built.stderr).trim().split("\n").slice(-5).join(" "))}`;
        read = await runIn([dotnet, program, ...files], cwd, build === undefined ? dotnetEnv(dotnet) : {
            ...dotnetEnv(dotnet),
            PDD_KIT_BUILD_DEFINES: build.defines, PDD_KIT_BUILD_FILES: build.files.join("\n"), PDD_KIT_BUILD_LANGVERSION: build.langVersion, PDD_KIT_BUILD_USINGS: build.usings, PDD_KIT_BUILD_NAME: build.name,
        });
    }
    finally {
        await rm(project, { recursive: true, force: true });
    }
    if (read.code !== 0)
        return `the program that reads palcs's compilation exited ${read.code ?? "without starting"}: ${printedTail(read.stderr.trim().split("\n").slice(-3).join(" "))}`;
    const markers = [];
    for (const line of read.stdout.split("\n").filter(Boolean)) {
        try {
            const value = JSON.parse(line);
            markers.push({ ...value, file: resolve(cwd, value.file) });
        }
        catch {
            return `the program that reads palcs's compilation printed a line that isn't JSON: ${printedTail(line.slice(0, 200))}`;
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
            lines.push(ledger.incomplete(`PALCS      diagnostics.json isn't a list of diagnostics: ${printedText(error instanceof Error ? error.message : String(error))}`));
        }
        for (const entry of entries) {
            const at = `${show(resolve(root, entry.file ?? ""))}:${(entry.range?.start?.line ?? -1) + 1}`;
            if (entry.code === "PALCS0900" || entry.code === "PALCS0902")
                fail(`ASSUMPTION ${entry.code} ${at}  ${printedText(entry.message ?? "")}  (an [Admit] or a Pal.Assume is never trusted, whatever comment it has: prove it instead)`);
            else if (entry.severity === "error")
                fail(`PALCS      ${printedText(entry.code ?? "?")} ${at}  ${printedText(entry.message ?? "")}`);
        }
    }
    // The modules F* verified with no error and no escape, by module name: the evidence a member was verified comes only from these.
    const verified = new Set();
    const modules = (await readdir(out).catch(() => [])).filter(name => name.endsWith(".fst") || name.endsWith(".fsti")).sort();
    for (const name of modules) {
        const messages = await readFile(join(out, `${name}.messages`), "utf8").catch(() => undefined);
        let clean = messages !== undefined;
        if (messages === undefined)
            lines.push(ledger.incomplete(`F*         ${printedPath(name)}: F* wasn't run on it, or its messages weren't kept in ${printedPath(`${name}.messages`)}`));
        else {
            const before = lines.length;
            const read = ledger.records(readFStarOutput(messages), printedPath(`${name}.messages`), lines);
            if (lines.length > before)
                clean = false;
            const issues = read.flatMap(record => record.kind === "issue" ? [record.issue] : []);
            const errorsReported = Math.max(0, ...read.flatMap(record => record.kind === "errors" ? [record.count] : []));
            // F*'s own count of the errors it reported is evidence of an error even when none of them is in the file.
            if (errorsReported > 0 && !issues.some(issue => issue.level === "Error")) {
                clean = false;
                fail(`F*         ${printedPath(name)}: F* says it reported ${errorsReported} error(s), and none of them is in its messages`);
            }
            for (const issue of issues) {
                const at = `${printedPath(basename(issue.file ?? name))}:${issue.line}`;
                if (issue.level === "Error") {
                    clean = false;
                    fail(`F*         ERROR ${issue.number ?? -1} ${at}: ${printedText(issue.text.slice(0, 300))}`);
                }
                else if (issue.number === escapeReport || issue.number === tacticAdmit) {
                    clean = false;
                    fail(`ESCAPE     F* reports ${issue.number}, ${at}: ${printedText(issue.text.slice(0, 300))}`);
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
            fail(`ESCAPE     generated ${printedPath(name)}:${marker.line}: ${marker.marker}: ${printedText(marker.text)}  (an assume or admit is never trusted, whatever comment it has: prove it instead)`);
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
                fail(`DRIFT      ${printedPath(pathFrom(root, file))}  ${build.name} compiles it, and palcs translated it with none of the project's other files`);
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
        return `dotnet msbuild can't evaluate ${csproj}: ${printedTail((evaluated.stdout + evaluated.stderr).trim().split("\n").slice(-3).join(" "))}`;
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
/** The most bytes the carried audit program may hold, far more than the PddKitAudit.lean pdd-kit ships. */
const auditProgramLimit = 1 << 20;
/**
 * Whether the file at `a` holds the program at `b`, the same bytes once each `\r\n` is read as `\n`, as trust-gate
 * --check reads the files it wrote: a checkout on Windows can write either line end. The program is read up to
 * `auditProgramLimit` bytes, and `a` up to the program's length with every line end doubled; a file that is no regular
 * file, or holds a byte past its limit however it grows while it is read, isn't it. Each is opened so that a pipe can't
 * block the read.
 */
function sameText(a, b) {
    const text = (path, limit) => {
        const fd = openSync(path, constants.O_RDONLY | (constants.O_NONBLOCK ?? 0));
        try {
            if (!fstatSync(fd).isFile())
                return undefined;
            const buffer = Buffer.alloc(limit + 1);
            let length = 0;
            while (length < buffer.length) {
                const read = readSync(fd, buffer, length, buffer.length - length, null);
                if (read === 0)
                    break;
                length += read;
            }
            return length > limit ? undefined : buffer.toString("latin1", 0, length).replaceAll("\r\n", "\n");
        }
        finally {
            closeSync(fd);
        }
    };
    try {
        const program = text(b, auditProgramLimit);
        return program !== undefined && text(a, 2 * program.length) === program;
    }
    catch {
        return false;
    }
}
/** Runs the gate `args` name, Lean's audit running `auditProgram`, PddKitAudit.lean, which an `--audit` must name, and gives back what to print and the exit code. */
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
        // --audit names the program Lean's audit runs, so it must be the one this gate carries, byte for byte but for line
        // ends: a file of the unit given there, as when the program is left out before the files, would be run as the audit
        // and checked as nothing. The audit then runs the program this gate carries, never the file named, read again.
        if (audit >= 0 && !sameText(resolve(program), auditProgram))
            return refused(backend, `--audit ${program} isn't the audit program this gate carries, PddKitAudit.lean, so Lean's audit would run something else: give .github/pdd-kit/PddKitAudit.lean there, or leave --audit out.`);
        const option = words.find(word => word.startsWith("--"));
        if (option !== undefined)
            return refused(backend, `trust-gate lemmascript has no option ${option}.`);
        if (!words.length)
            return refused(backend, "trust-gate lemmascript needs the .ts files to check.");
        const result = await lemmascriptTrust({ files: words.map(file => resolve(file)), root: top, auditProgram: resolve(auditProgram) });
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
export { trustGateModule };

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
